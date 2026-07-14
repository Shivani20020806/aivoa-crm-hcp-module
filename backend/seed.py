"""
Seed the database with mock HCP and Sample data.
"""

from database import SessionLocal, engine, Base
from models import HCP, Sample, FollowUpTask


def seed_database():
    """Create tables and insert initial mock data if empty."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(HCP).count() == 0:
            hcps = [
                HCP(
                    name="Dr. Sarah Chen",
                    specialty="Cardiology",
                    institution="Metropolitan Heart Institute",
                    email="sarah.chen@mhi.org",
                ),
                HCP(
                    name="Dr. James Okonkwo",
                    specialty="Oncology",
                    institution="City Cancer Center",
                    email="j.okonkwo@ccc.org",
                ),
                HCP(
                    name="Dr. Priya Sharma",
                    specialty="Endocrinology",
                    institution="Regional Diabetes Clinic",
                    email="p.sharma@rdc.org",
                ),
                HCP(
                    name="Dr. Michael Torres",
                    specialty="Neurology",
                    institution="NeuroCare Associates",
                    email="m.torres@neurocare.com",
                ),
                HCP(
                    name="Dr. Emily Watson",
                    specialty="Cardiology",
                    institution="Riverside Medical Group",
                    email="e.watson@rmg.com",
                ),
                HCP(
                    name="Dr. Rajesh Patel",
                    specialty="Pulmonology",
                    institution="BreathWell Pulmonary",
                    email="r.patel@breathwell.org",
                ),
                HCP(
                    name="Dr. Lisa Nguyen",
                    specialty="Rheumatology",
                    institution="Joint Health Partners",
                    email="l.nguyen@jhp.org",
                ),
                HCP(
                    name="Dr. David Kim",
                    specialty="Oncology",
                    institution="City Cancer Center",
                    email="d.kim@ccc.org",
                ),
            ]
            db.add_all(hcps)

        if db.query(Sample).count() == 0:
            samples = [
                Sample(name="Cardiozol 10mg", stock_quantity=120, product_code="CZ-10"),
                Sample(name="Cardiozol 20mg", stock_quantity=85, product_code="CZ-20"),
                Sample(name="OncoRelief 50mg", stock_quantity=40, product_code="OR-50"),
                Sample(name="GlucoSync Pen", stock_quantity=200, product_code="GS-P"),
                Sample(name="NeuroCalm 5mg", stock_quantity=60, product_code="NC-5"),
                Sample(name="PulmoEase Inhaler", stock_quantity=95, product_code="PE-I"),
                Sample(name="RheumaFlex Gel", stock_quantity=150, product_code="RF-G"),
                Sample(name="Cardiozol XR", stock_quantity=25, product_code="CZ-XR"),
            ]
            db.add_all(samples)

        if db.query(FollowUpTask).count() == 0:
            db.add(
                FollowUpTask(
                    description="Send Cardiozol efficacy reprint to Dr. Sarah Chen",
                    status="pending",
                )
            )

        db.commit()
        print("Database seeded successfully.")
    except Exception as exc:
        db.rollback()
        print(f"Seed failed: {exc}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
