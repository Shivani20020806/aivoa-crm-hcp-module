"""
Exactly 5 LangGraph/LangChain tools for the HCP CRM agent:
  1. log_interaction
  2. edit_interaction
  3. search_hcp
  4. check_sample_inventory
  5. schedule_followup
"""

from __future__ import annotations

import json
from datetime import date, time, datetime
from typing import Optional, Any, Dict, List

from langchain_core.tools import tool
from database import SessionLocal
from models import HCP, Interaction, Sample, FollowUpTask


def _parse_date(value: Optional[str]) -> date:
    """Parse ISO date string; fall back to today."""
    if not value:
        return date.today()
    try:
        return date.fromisoformat(value[:10])
    except ValueError:
        return date.today()


def _parse_time(value: Optional[str]) -> Optional[time]:
    if not value:
        return None
    try:
        parts = value.replace(".", ":").split(":")
        return time(int(parts[0]), int(parts[1]) if len(parts) > 1 else 0)
    except (ValueError, IndexError):
        return None


def _interaction_to_dict(interaction: Interaction, hcp: Optional[HCP] = None) -> Dict[str, Any]:
    """Serialize an Interaction into a form-friendly dict for the frontend."""
    result = {
        "interaction_id": interaction.id,
        "hcp_id": interaction.hcp_id,
        "hcp_name": hcp.name if hcp else (interaction.hcp.name if interaction.hcp else None),
        "interaction_type": interaction.interaction_type,
        "date": interaction.date.isoformat() if interaction.date else None,
        "time": interaction.time.strftime("%H:%M") if interaction.time else None,
        "attendees": interaction.attendees,
        "topics_discussed": interaction.topics_discussed,
        "materials_shared": interaction.materials_shared,
        "samples_distributed": interaction.samples_distributed,
        "sentiment": interaction.sentiment,
        "outcomes": interaction.outcomes,
        "follow_up_actions": interaction.follow_up_actions,
    }
    return result


@tool
def log_interaction(
    hcp_name: str,
    topics_discussed: str,
    interaction_type: str = "Meeting",
    date_str: Optional[str] = None,
    time_str: Optional[str] = None,
    attendees: Optional[str] = None,
    materials_shared: Optional[str] = None,
    samples_distributed: Optional[str] = None,
    sentiment: str = "Neutral",
    outcomes: Optional[str] = None,
    follow_up_actions: Optional[str] = None,
) -> str:
    """
    Extract structured fields from an unstructured conversation and save a new
    HCP interaction to the database.

    Args:
        hcp_name: Full name of the healthcare professional (e.g. "Dr. Sarah Chen").
        topics_discussed: Summary of topics covered during the visit/call.
        interaction_type: Either "Meeting" or "Call".
        date_str: Interaction date in YYYY-MM-DD format.
        time_str: Interaction time in HH:MM format.
        attendees: Comma-separated list of attendees.
        materials_shared: Marketing/clinical materials shared.
        samples_distributed: Product samples given to the HCP.
        sentiment: Overall sentiment — "Positive", "Neutral", or "Negative".
        outcomes: Key outcomes or commitments from the interaction.
        follow_up_actions: Agreed follow-up actions.
    """
    db = SessionLocal()
    try:
        # Fuzzy-ish name lookup
        hcp = (
            db.query(HCP)
            .filter(HCP.name.ilike(f"%{hcp_name}%"))
            .first()
        )
        if not hcp:
            return json.dumps(
                {
                    "success": False,
                    "error": f"HCP '{hcp_name}' not found. Use search_hcp first.",
                }
            )

        # Deduct sample stock if samples were distributed
        if samples_distributed:
            for part in samples_distributed.split(","):
                part = part.strip()
                if not part:
                    continue
                sample = db.query(Sample).filter(Sample.name.ilike(f"%{part}%")).first()
                if sample and sample.stock_quantity > 0:
                    sample.stock_quantity = max(0, sample.stock_quantity - 1)

        interaction = Interaction(
            hcp_id=hcp.id,
            interaction_type=interaction_type if interaction_type in ("Meeting", "Call") else "Meeting",
            date=_parse_date(date_str),
            time=_parse_time(time_str),
            attendees=attendees or hcp.name,
            topics_discussed=topics_discussed,
            materials_shared=materials_shared,
            samples_distributed=samples_distributed,
            sentiment=sentiment if sentiment in ("Positive", "Neutral", "Negative") else "Neutral",
            outcomes=outcomes,
            follow_up_actions=follow_up_actions,
        )
        db.add(interaction)
        db.commit()
        db.refresh(interaction)

        form_data = _interaction_to_dict(interaction, hcp)
        return json.dumps(
            {
                "success": True,
                "message": f"Interaction logged for {hcp.name} (ID {interaction.id}).",
                "form_updates": form_data,
                "interaction_id": interaction.id,
            }
        )
    except Exception as exc:
        db.rollback()
        return json.dumps({"success": False, "error": str(exc)})
    finally:
        db.close()


@tool
def edit_interaction(
    interaction_id: int,
    hcp_name: Optional[str] = None,
    topics_discussed: Optional[str] = None,
    interaction_type: Optional[str] = None,
    date_str: Optional[str] = None,
    time_str: Optional[str] = None,
    attendees: Optional[str] = None,
    materials_shared: Optional[str] = None,
    samples_distributed: Optional[str] = None,
    sentiment: Optional[str] = None,
    outcomes: Optional[str] = None,
    follow_up_actions: Optional[str] = None,
) -> str:
    """
    Update an existing interaction entry in the database.
    Only provided fields are changed; omit fields that should stay the same.

    Args:
        interaction_id: ID of the interaction to update.
        hcp_name: New HCP name if changing the linked professional.
        topics_discussed: Updated topics summary.
        interaction_type: "Meeting" or "Call".
        date_str: New date YYYY-MM-DD.
        time_str: New time HH:MM.
        attendees: Updated attendees list.
        materials_shared: Updated materials.
        samples_distributed: Updated samples.
        sentiment: "Positive", "Neutral", or "Negative".
        outcomes: Updated outcomes.
        follow_up_actions: Updated follow-up actions.
    """
    db = SessionLocal()
    try:
        interaction = db.query(Interaction).filter(Interaction.id == interaction_id).first()
        if not interaction:
            return json.dumps({"success": False, "error": f"Interaction {interaction_id} not found."})

        if hcp_name:
            hcp = db.query(HCP).filter(HCP.name.ilike(f"%{hcp_name}%")).first()
            if hcp:
                interaction.hcp_id = hcp.id
            else:
                return json.dumps({"success": False, "error": f"HCP '{hcp_name}' not found."})

        if topics_discussed is not None:
            interaction.topics_discussed = topics_discussed
        if interaction_type is not None:
            interaction.interaction_type = interaction_type
        if date_str is not None:
            interaction.date = _parse_date(date_str)
        if time_str is not None:
            interaction.time = _parse_time(time_str)
        if attendees is not None:
            interaction.attendees = attendees
        if materials_shared is not None:
            interaction.materials_shared = materials_shared
        if samples_distributed is not None:
            interaction.samples_distributed = samples_distributed
        if sentiment is not None:
            interaction.sentiment = sentiment
        if outcomes is not None:
            interaction.outcomes = outcomes
        if follow_up_actions is not None:
            interaction.follow_up_actions = follow_up_actions

        interaction.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(interaction)

        hcp = db.query(HCP).filter(HCP.id == interaction.hcp_id).first()
        form_data = _interaction_to_dict(interaction, hcp)
        return json.dumps(
            {
                "success": True,
                "message": f"Interaction {interaction_id} updated.",
                "form_updates": form_data,
                "interaction_id": interaction.id,
            }
        )
    except Exception as exc:
        db.rollback()
        return json.dumps({"success": False, "error": str(exc)})
    finally:
        db.close()


@tool
def search_hcp(query: str) -> str:
    """
    Search the database for HCP profiles by name or specialty.

    Args:
        query: Name fragment or specialty to search for (e.g. "Chen", "Cardiology").
    """
    db = SessionLocal()
    try:
        results = (
            db.query(HCP)
            .filter(
                (HCP.name.ilike(f"%{query}%")) | (HCP.specialty.ilike(f"%{query}%"))
            )
            .limit(10)
            .all()
        )
        if not results:
            return json.dumps({"success": True, "count": 0, "hcps": [], "message": f"No HCPs matched '{query}'."})

        hcps = [
            {
                "id": h.id,
                "name": h.name,
                "specialty": h.specialty,
                "institution": h.institution,
                "email": h.email,
            }
            for h in results
        ]
        return json.dumps({"success": True, "count": len(hcps), "hcps": hcps})
    finally:
        db.close()


@tool
def check_sample_inventory(product_name: Optional[str] = None) -> str:
    """
    Check available quantities of drug/product samples.
    If product_name is omitted, returns the full inventory.

    Args:
        product_name: Optional product name fragment (e.g. "Cardiozol").
    """
    db = SessionLocal()
    try:
        q = db.query(Sample)
        if product_name:
            q = q.filter(Sample.name.ilike(f"%{product_name}%"))
        samples = q.all()
        if not samples:
            return json.dumps(
                {
                    "success": True,
                    "count": 0,
                    "samples": [],
                    "message": f"No samples matched '{product_name}'.",
                }
            )
        data = [
            {
                "id": s.id,
                "name": s.name,
                "stock_quantity": s.stock_quantity,
                "product_code": s.product_code,
                "low_stock": s.stock_quantity < 30,
            }
            for s in samples
        ]
        return json.dumps({"success": True, "count": len(data), "samples": data})
    finally:
        db.close()


@tool
def schedule_followup(
    description: str,
    hcp_name: Optional[str] = None,
    interaction_id: Optional[int] = None,
    due_date: Optional[str] = None,
) -> str:
    """
    Create a pending follow-up task/action in the database.

    Args:
        description: What the rep should do as follow-up.
        hcp_name: Optional HCP to associate with this task.
        interaction_id: Optional related interaction ID.
        due_date: Optional due date YYYY-MM-DD.
    """
    db = SessionLocal()
    try:
        hcp_id = None
        if hcp_name:
            hcp = db.query(HCP).filter(HCP.name.ilike(f"%{hcp_name}%")).first()
            if hcp:
                hcp_id = hcp.id

        task = FollowUpTask(
            hcp_id=hcp_id,
            interaction_id=interaction_id,
            description=description,
            due_date=_parse_date(due_date) if due_date else None,
            status="pending",
        )
        db.add(task)
        db.commit()
        db.refresh(task)

        return json.dumps(
            {
                "success": True,
                "message": f"Follow-up scheduled (ID {task.id}).",
                "followup": {
                    "id": task.id,
                    "description": task.description,
                    "due_date": task.due_date.isoformat() if task.due_date else None,
                    "status": task.status,
                    "hcp_id": task.hcp_id,
                },
                "suggested_followups": [task.description],
            }
        )
    except Exception as exc:
        db.rollback()
        return json.dumps({"success": False, "error": str(exc)})
    finally:
        db.close()


# Export the exact 5 tools as a list for the agent
AGENT_TOOLS = [
    log_interaction,
    edit_interaction,
    search_hcp,
    check_sample_inventory,
    schedule_followup,
]
