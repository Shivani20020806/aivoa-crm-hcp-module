"""
FastAPI entrypoint for the AI-First CRM HCP Module.
Endpoints:
  POST /api/chat
  POST /api/interactions
  PUT  /api/interactions/{id}
  GET  /api/hcps
  GET  /api/samples
  GET  /api/followups
"""

import os
from datetime import date
from typing import List, Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from database import get_db, engine, Base
from models import HCP, Interaction, Sample, FollowUpTask
from schemas import (
    ChatRequest,
    ChatResponse,
    HCPOut,
    SampleOut,
    InteractionCreate,
    InteractionUpdate,
    InteractionOut,
    FollowUpOut,
)
from agent import run_chat_safe
from seed import seed_database

load_dotenv()

# Create tables & seed on startup
Base.metadata.create_all(bind=engine)
seed_database()

app = FastAPI(
    title="AI-First CRM HCP Module",
    description="Log Interaction Screen — backend API with LangGraph + Groq",
    version="1.0.0",
)

cors_origins = [
    o.strip()
    for o in os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://localhost:3000"
    ).split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── Health ──────────────────────────────────────────────────────────────────

@app.get("/")
def root():
    return {"status": "ok", "service": "AI-First CRM HCP Module"}


@app.get("/api/health")
def health():
    return {"status": "healthy"}


# ─── Chat (LangGraph agent) ──────────────────────────────────────────────────

@app.post("/api/chat", response_model=ChatResponse)
def chat(payload: ChatRequest):
    """
    Send a message to the LangGraph agent.
    Returns the assistant reply plus any form field updates from tools.
    """
    history = [
        {"role": m.role, "content": m.content} for m in (payload.history or [])
    ]
    result = run_chat_safe(
        user_message=payload.message,
        history=history,
        form_state=payload.form_state,
    )
    return ChatResponse(
        reply=result["reply"],
        form_updates=result.get("form_updates"),
        tool_calls=result.get("tool_calls") or [],
        suggested_followups=result.get("suggested_followups") or [],
        interaction_id=result.get("interaction_id"),
    )


# ─── Interactions CRUD ───────────────────────────────────────────────────────

@app.post("/api/interactions", response_model=InteractionOut)
def create_interaction(payload: InteractionCreate, db: Session = Depends(get_db)):
    """Manually log an interaction from the structured form."""
    hcp = db.query(HCP).filter(HCP.id == payload.hcp_id).first()
    if not hcp:
        raise HTTPException(status_code=404, detail="HCP not found")

    interaction = Interaction(
        hcp_id=payload.hcp_id,
        interaction_type=payload.interaction_type or "Meeting",
        date=payload.date or date.today(),
        time=payload.time,
        attendees=payload.attendees,
        topics_discussed=payload.topics_discussed,
        materials_shared=payload.materials_shared,
        samples_distributed=payload.samples_distributed,
        sentiment=payload.sentiment or "Neutral",
        outcomes=payload.outcomes,
        follow_up_actions=payload.follow_up_actions,
    )
    db.add(interaction)
    db.commit()
    db.refresh(interaction)
    return interaction


@app.put("/api/interactions/{interaction_id}", response_model=InteractionOut)
def update_interaction(
    interaction_id: int,
    payload: InteractionUpdate,
    db: Session = Depends(get_db),
):
    """Manually update an existing interaction."""
    interaction = (
        db.query(Interaction).filter(Interaction.id == interaction_id).first()
    )
    if not interaction:
        raise HTTPException(status_code=404, detail="Interaction not found")

    updates = payload.model_dump(exclude_unset=True)
    for key, value in updates.items():
        setattr(interaction, key, value)

    db.commit()
    db.refresh(interaction)
    return interaction


@app.get("/api/interactions", response_model=List[InteractionOut])
def list_interactions(
    hcp_id: Optional[int] = None,
    limit: int = 50,
    db: Session = Depends(get_db),
):
    q = db.query(Interaction).order_by(Interaction.created_at.desc())
    if hcp_id:
        q = q.filter(Interaction.hcp_id == hcp_id)
    return q.limit(limit).all()


@app.get("/api/interactions/{interaction_id}", response_model=InteractionOut)
def get_interaction(interaction_id: int, db: Session = Depends(get_db)):
    interaction = (
        db.query(Interaction).filter(Interaction.id == interaction_id).first()
    )
    if not interaction:
        raise HTTPException(status_code=404, detail="Interaction not found")
    return interaction


# ─── Helper data for form dropdowns ──────────────────────────────────────────

@app.get("/api/hcps", response_model=List[HCPOut])
def list_hcps(q: Optional[str] = None, db: Session = Depends(get_db)):
    query = db.query(HCP)
    if q:
        query = query.filter(
            (HCP.name.ilike(f"%{q}%")) | (HCP.specialty.ilike(f"%{q}%"))
        )
    return query.order_by(HCP.name).all()


@app.get("/api/samples", response_model=List[SampleOut])
def list_samples(db: Session = Depends(get_db)):
    return db.query(Sample).order_by(Sample.name).all()


@app.get("/api/followups", response_model=List[FollowUpOut])
def list_followups(status: str = "pending", db: Session = Depends(get_db)):
    return (
        db.query(FollowUpTask)
        .filter(FollowUpTask.status == status)
        .order_by(FollowUpTask.created_at.desc())
        .all()
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
