"""
LangGraph StateGraph agent powered by Groq.

Flow:
  START → agent (LLM + tool binding) → tools (if needed) → agent → END
"""

from __future__ import annotations

import json
import os
import operator
import re
from typing import Annotated, Any, Dict, List, Optional, Sequence, TypedDict

from dotenv import load_dotenv
from langchain_core.messages import (
    AIMessage,
    BaseMessage,
    HumanMessage,
    SystemMessage,
    ToolMessage,
)
from langchain_groq import ChatGroq
from langgraph.graph import END, StateGraph
from langgraph.prebuilt import ToolNode

from tools import AGENT_TOOLS, schedule_followup

load_dotenv()

SYSTEM_PROMPT = """You are an AI assistant for pharmaceutical sales representatives logging
HCP (Healthcare Professional) interactions in a CRM system.

You have exactly these 5 tools:
1. log_interaction — save a new interaction from natural language
2. edit_interaction — update an existing interaction by ID
3. search_hcp — look up HCPs by name or specialty
4. check_sample_inventory — check sample stock levels
5. schedule_followup — create a pending follow-up task

Tool-calling rules (IMPORTANT — Groq requires clean tool args):
- Call only ONE tool at a time.
- Always include every REQUIRED argument with a simple string or number.
- Do NOT invent nested JSON inside arguments. Use plain strings.
- For schedule_followup: pass description (required) and hcp_name when known.
- For "yes" / "please proceed" replies: call schedule_followup with a clear description
  taken from the conversation (what to send, to which doctor).
- When the rep describes a visit/call, call log_interaction.
- Confirm sentiment as Positive, Neutral, or Negative.
- Keep replies concise and professional.
"""


class AgentState(TypedDict):
    """LangGraph conversation state."""

    messages: Annotated[Sequence[BaseMessage], operator.add]
    form_updates: Optional[Dict[str, Any]]
    tool_calls_log: Annotated[List[Dict[str, Any]], operator.add]
    suggested_followups: Annotated[List[str], operator.add]
    interaction_id: Optional[int]


def _build_llm():
    """Create the Groq chat model; falls back to a stub if no API key."""
    api_key = os.getenv("GROQ_API_KEY", "")
    if not api_key or api_key.startswith("your_"):
        return None
    # Prefer a model with stronger tool-calling; override via GROQ_MODEL
    model = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")
    return ChatGroq(
        model=model,
        temperature=0.1,
        groq_api_key=api_key,
    )


def _extract_tool_side_effects(tool_name: str, content: str) -> Dict[str, Any]:
    """Parse tool JSON output for form updates / follow-ups / interaction id."""
    effects: Dict[str, Any] = {
        "form_updates": None,
        "suggested_followups": [],
        "interaction_id": None,
        "tool_entry": {"name": tool_name, "result": content},
    }
    try:
        data = json.loads(content)
    except (json.JSONDecodeError, TypeError):
        return effects

    if isinstance(data, dict):
        if data.get("form_updates"):
            effects["form_updates"] = data["form_updates"]
        if data.get("interaction_id"):
            effects["interaction_id"] = data["interaction_id"]
        if data.get("suggested_followups"):
            effects["suggested_followups"] = data["suggested_followups"]
        if tool_name == "schedule_followup" and data.get("followup"):
            effects["suggested_followups"] = [
                data["followup"].get("description", "")
            ]
    return effects


def _is_affirmation(text: str) -> bool:
    t = text.strip().lower()
    return bool(
        re.match(
            r"^(yes|y|yeah|yep|ok|okay|sure|please|yes please|please proceed|"
            r"go ahead|proceed|do it|confirm)[.!]*$",
            t,
        )
    )


def _extract_followup_from_history(
    history: Optional[List[Dict[str, str]]],
) -> Optional[Dict[str, str]]:
    """Pull a follow-up description/HCP from the last AI suggestion."""
    if not history:
        return None
    for msg in reversed(history):
        role = msg.get("role") if isinstance(msg, dict) else None
        content = msg.get("content") if isinstance(msg, dict) else ""
        if role != "assistant" or not content:
            continue
        # Skip prior error messages
        if "couldn't process" in content.lower() or "error code" in content.lower():
            continue
        # Look for schedule / follow-up intent in recent assistant text
        lower = content.lower()
        if "follow-up" in lower or "follow up" in lower or "schedule" in lower:
            hcp_match = re.search(
                r"(Dr\.?\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)", content
            )
            hcp_name = hcp_match.group(1) if hcp_match else None
            # Prefer the actionable part, e.g. "sending product samples..."
            desc = None
            m = re.search(
                r"(?:schedule(?: a)? follow[- ]?up(?: task)? (?:for )?|follow[- ]?up(?: task)? (?:for )?)"
                r"(.+?)(?:\.|$|\n|Would you)",
                content,
                re.IGNORECASE,
            )
            if m:
                desc = m.group(1).strip(" :,-")
            if not desc:
                for sentence in re.split(r"[.?\n]", content):
                    s = sentence.strip()
                    if any(
                        k in s.lower()
                        for k in ("send", "sending", "sample", "trial", "task")
                    ):
                        desc = s
                        break
            if not desc:
                desc = "Follow up with HCP"
            # Normalize leading gerunds into a clean task phrase
            desc = re.sub(
                r"^(for\s+)?", "", desc, flags=re.IGNORECASE
            ).strip()
            if not desc.lower().startswith(("send", "schedule", "call", "email", "follow")):
                desc = f"Follow up: {desc}"
            return {"description": desc[:280], "hcp_name": hcp_name or ""}
    return None


def _direct_schedule_followup(
    user_message: str,
    history: Optional[List[Dict[str, str]]],
    form_state: Optional[Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    """
    When the user simply confirms ('yes'), schedule follow-up from context
    without relying on the LLM to emit a tool call (avoids Groq tool errors).
    """
    if not _is_affirmation(user_message):
        return None

    extracted = _extract_followup_from_history(history)
    if not extracted:
        return None

    hcp_name = extracted.get("hcp_name") or (form_state or {}).get("hcp_name") or ""
    description = extracted.get("description") or "Follow up with HCP"
    # Prefer a clean description that already includes the HCP name
    if hcp_name and hcp_name.lower() not in description.lower():
        description = f"{description.rstrip('.')} for {hcp_name}"
    # Fix truncated "Dr" endings from sentence split
    description = re.sub(r"\bDr\.?\s*$", hcp_name or "HCP", description).strip()

    raw = schedule_followup.invoke(
        {
            "description": description,
            "hcp_name": hcp_name or None,
            "interaction_id": (form_state or {}).get("interaction_id"),
            "due_date": None,
        }
    )
    try:
        data = json.loads(raw) if isinstance(raw, str) else raw
    except (json.JSONDecodeError, TypeError):
        data = {"success": False, "error": str(raw)}

    if not data.get("success"):
        return {
            "reply": f"I tried to schedule the follow-up but hit an issue: {data.get('error', 'unknown')}",
            "form_updates": None,
            "tool_calls": [{"name": "schedule_followup", "result": raw}],
            "suggested_followups": [],
            "interaction_id": (form_state or {}).get("interaction_id"),
        }

    followup = data.get("followup") or {}
    desc = followup.get("description") or description
    return {
        "reply": f"Follow-up scheduled: {desc}",
        "form_updates": None,
        "tool_calls": [{"name": "schedule_followup", "result": raw}],
        "suggested_followups": [desc],
        "interaction_id": (form_state or {}).get("interaction_id"),
    }


def build_agent_graph():
    """Compile the StateGraph for the CRM chat agent."""
    llm = _build_llm()
    tools = AGENT_TOOLS
    tool_node = ToolNode(tools)

    if llm is not None:
        llm_with_tools = llm.bind_tools(tools)
    else:
        llm_with_tools = None

    def agent_node(state: AgentState) -> Dict[str, Any]:
        """Call the LLM (or offline fallback) with conversation messages."""
        messages = list(state["messages"])

        if not messages or not isinstance(messages[0], SystemMessage):
            messages = [SystemMessage(content=SYSTEM_PROMPT)] + messages

        if llm_with_tools is None:
            last_user = next(
                (m.content for m in reversed(messages) if isinstance(m, HumanMessage)),
                "",
            )
            demo_reply = (
                "⚠️ Groq API key not configured. Set GROQ_API_KEY in backend/.env "
                "to enable the live agent.\n\n"
                f"I received your message: \"{last_user[:200]}\". "
                "In demo mode I cannot call tools. Please use the left-hand form "
                "to log the interaction manually, or add your Groq key and retry."
            )
            return {"messages": [AIMessage(content=demo_reply)]}

        try:
            response = llm_with_tools.invoke(messages)
            return {"messages": [response]}
        except Exception as exc:
            err = str(exc)
            # Groq sometimes rejects malformed tool calls — reply without tools
            if "Failed to call a function" in err or "failed_generation" in err:
                plain = llm.invoke(
                    messages
                    + [
                        SystemMessage(
                            content=(
                                "Do NOT call tools this turn. Reply briefly in plain text. "
                                "If the user confirmed a follow-up, acknowledge and ask them "
                                "to type the exact follow-up in one sentence "
                                "(e.g. 'Schedule follow-up: send samples to Dr. Lee')."
                            )
                        )
                    ]
                )
                return {"messages": [plain]}
            raise

    def should_continue(state: AgentState) -> str:
        last = state["messages"][-1]
        if isinstance(last, AIMessage) and getattr(last, "tool_calls", None):
            return "tools"
        return "end"

    def tools_with_effects(state: AgentState) -> Dict[str, Any]:
        result = tool_node.invoke(state)
        tool_messages: List[ToolMessage] = result.get("messages", [])

        form_updates = state.get("form_updates")
        interaction_id = state.get("interaction_id")
        suggested: List[str] = []
        log: List[Dict[str, Any]] = []

        last_ai = None
        for msg in reversed(state["messages"]):
            if isinstance(msg, AIMessage):
                last_ai = msg
                break

        name_by_id = {}
        if last_ai and getattr(last_ai, "tool_calls", None):
            for tc in last_ai.tool_calls:
                name_by_id[tc["id"]] = tc["name"]

        for tm in tool_messages:
            tool_name = name_by_id.get(getattr(tm, "tool_call_id", ""), "unknown")
            effects = _extract_tool_side_effects(tool_name, tm.content)
            log.append(effects["tool_entry"])
            if effects["form_updates"]:
                form_updates = effects["form_updates"]
            if effects["interaction_id"]:
                interaction_id = effects["interaction_id"]
            suggested.extend(effects["suggested_followups"])

        return {
            "messages": tool_messages,
            "form_updates": form_updates,
            "interaction_id": interaction_id,
            "suggested_followups": suggested,
            "tool_calls_log": log,
        }

    graph = StateGraph(AgentState)
    graph.add_node("agent", agent_node)
    graph.add_node("tools", tools_with_effects)
    graph.set_entry_point("agent")
    graph.add_conditional_edges(
        "agent",
        should_continue,
        {"tools": "tools", "end": END},
    )
    graph.add_edge("tools", "agent")

    return graph.compile()


# Singleton compiled graph
crm_agent = build_agent_graph()


def _clean_history(history: Optional[List[Dict[str, str]]]) -> List[Dict[str, str]]:
    """Drop noisy error bubbles so they don't confuse the next LLM turn."""
    cleaned: List[Dict[str, str]] = []
    for msg in history or []:
        content = msg.get("content") if isinstance(msg, dict) else ""
        if not content:
            continue
        if "couldn't process that request" in content.lower():
            continue
        if "error code:" in content.lower() or "failed_generation" in content.lower():
            continue
        cleaned.append({"role": msg["role"], "content": content})
    # Keep last 8 turns to stay within context
    return cleaned[-8:]


def run_chat(
    user_message: str,
    history: Optional[List[Dict[str, str]]] = None,
    form_state: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Invoke the agent with a user message and optional prior history.
    Returns reply text plus any form updates produced by tools.
    """
    # Fast-path: user confirmed a follow-up → call tool directly
    direct = _direct_schedule_followup(user_message, history, form_state)
    if direct:
        return direct

    messages: List[BaseMessage] = [SystemMessage(content=SYSTEM_PROMPT)]

    if form_state:
        messages.append(
            SystemMessage(
                content=f"Current form state (JSON):\n{json.dumps(form_state)}"
            )
        )

    for msg in _clean_history(history):
        role = msg.get("role")
        content = msg.get("content", "")
        if role == "user":
            messages.append(HumanMessage(content=content))
        elif role == "assistant":
            messages.append(AIMessage(content=content))

    messages.append(HumanMessage(content=user_message))

    initial_state: AgentState = {
        "messages": messages,
        "form_updates": None,
        "tool_calls_log": [],
        "suggested_followups": [],
        "interaction_id": None,
    }

    final_state = crm_agent.invoke(initial_state)

    reply = ""
    for msg in reversed(final_state["messages"]):
        if isinstance(msg, AIMessage) and not getattr(msg, "tool_calls", None):
            reply = msg.content if isinstance(msg.content, str) else str(msg.content)
            break

    return {
        "reply": reply or "Done.",
        "form_updates": final_state.get("form_updates"),
        "tool_calls": final_state.get("tool_calls_log") or [],
        "suggested_followups": final_state.get("suggested_followups") or [],
        "interaction_id": final_state.get("interaction_id"),
    }


def run_chat_safe(
    user_message: str,
    history: Optional[List[Dict[str, str]]] = None,
    form_state: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Like run_chat but returns a friendly reply instead of raising on Groq errors."""
    try:
        return run_chat(user_message, history, form_state)
    except Exception as exc:
        err = str(exc)
        if "model_decommissioned" in err or "decommissioned" in err.lower():
            hint = (
                "The configured Groq model is no longer available. "
                "Set GROQ_MODEL=llama-3.3-70b-versatile in backend/.env and restart."
            )
        elif "401" in err or "invalid_api_key" in err.lower():
            hint = "Invalid Groq API key. Check GROQ_API_KEY in backend/.env."
        elif "Failed to call a function" in err or "failed_generation" in err:
            hint = (
                "The AI had trouble calling a tool. Please rephrase with full details, e.g.\n"
                "\"Schedule follow-up: send product samples and trial data to Dr. John Lee\""
            )
        else:
            hint = "Please try again with a fuller description of the HCP interaction."
        return {
            "reply": f"Sorry — {hint}",
            "form_updates": None,
            "tool_calls": [],
            "suggested_followups": [],
            "interaction_id": None,
        }
