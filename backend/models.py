import datetime
from sqlalchemy import Boolean, CheckConstraint, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from .database import Base


def _utc_now_naive() -> datetime.datetime:
    """Return current UTC timestamp as a naive datetime (matches TIMESTAMP WITHOUT TIME ZONE)."""
    return datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)


class Admin(Base):
    __tablename__ = "admin"

    admin_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    username = Column(String(50), unique=True, nullable=False, index=True)
    email = Column(String(120), unique=True, nullable=False, index=True)
    password = Column(String(255), nullable=False)
    created_at = Column(DateTime, default=_utc_now_naive, nullable=False)

    # Relationships
    moderators = relationship("Moderator", back_populates="admin")


class Moderator(Base):
    __tablename__ = "moderator"

    moderator_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    admin_id = Column(Integer, ForeignKey("admin.admin_id"), nullable=True, index=True)
    username = Column(String(50), unique=True, nullable=False, index=True)
    email = Column(String(120), unique=True, nullable=False, index=True)
    password = Column(String(255), nullable=False)
    created_at = Column(DateTime, default=_utc_now_naive, nullable=False)

    # Relationships
    admin = relationship("Admin", back_populates="moderators")
    attackers = relationship("Attacker", back_populates="moderator")
    defenders = relationship("Defender", back_populates="moderator")
    challenges = relationship("Challenge", back_populates="moderator")


class Attacker(Base):
    __tablename__ = "attacker"
    __table_args__ = (
        CheckConstraint("age IS NULL OR (age >= 13 AND age <= 120)", name="ck_attacker_age_range"),
    )

    attacker_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    moderator_id = Column(Integer, ForeignKey("moderator.moderator_id"), nullable=True, index=True)
    username = Column(String(50), unique=True, nullable=False, index=True)
    email = Column(String(120), unique=True, nullable=False, index=True)
    password = Column(String(255), nullable=False)
    age = Column(Integer, nullable=True)
    accepted_terms_version = Column(String(40), nullable=True)
    accepted_terms_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=_utc_now_naive, nullable=False)

    # Relationships
    moderator = relationship("Moderator", back_populates="attackers")
    attempts = relationship("Attempt", back_populates="attacker")


class Defender(Base):
    __tablename__ = "defender"
    __table_args__ = (
        CheckConstraint("age IS NULL OR (age >= 13 AND age <= 120)", name="ck_defender_age_range"),
    )

    defender_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    moderator_id = Column(Integer, ForeignKey("moderator.moderator_id"), nullable=True, index=True)
    username = Column(String(50), unique=True, nullable=False, index=True)
    email = Column(String(120), unique=True, nullable=False, index=True)
    password = Column(String(255), nullable=False)
    age = Column(Integer, nullable=True)
    accepted_terms_version = Column(String(40), nullable=True)
    accepted_terms_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=_utc_now_naive, nullable=False)

    # Relationships
    moderator = relationship("Moderator", back_populates="defenders")
    defenses = relationship("Defense", back_populates="defender")


class Challenge(Base):
    __tablename__ = "challenges"

    challenge_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    moderator_id = Column(Integer, ForeignKey("moderator.moderator_id"), nullable=True, index=True)
    title = Column(String(100), nullable=False)
    vulnerability_type = Column(String(50), nullable=False)
    difficulty = Column(String(20), default="Medium", nullable=False)
    dvwa_page_ref = Column(String(100), nullable=False)
    reference_payload = Column(Text, nullable=False)

    # Relationships
    moderator = relationship("Moderator", back_populates="challenges")
    attempts = relationship("Attempt", back_populates="challenge")
    defenses = relationship("Defense", back_populates="challenge")
    alerts = relationship("Alert", back_populates="challenge")


class Attempt(Base):
    __tablename__ = "attempts"

    attempt_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    attacker_id = Column(Integer, ForeignKey("attacker.attacker_id"), nullable=False, index=True)
    challenge_id = Column(Integer, ForeignKey("challenges.challenge_id"), nullable=False, index=True)
    payload_used = Column(Text, nullable=False)
    target_security_level = Column(String(20), default="low", nullable=False)
    status = Column(String(20), nullable=False)  # 'success', 'failed', 'blocked'
    timestamp = Column(DateTime, default=_utc_now_naive, nullable=False, index=True)
    score_earned = Column(Integer, default=0, nullable=False)

    # Relationships
    attacker = relationship("Attacker", back_populates="attempts")
    challenge = relationship("Challenge", back_populates="attempts")


class Defense(Base):
    __tablename__ = "defenses"

    defense_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    defender_id = Column(Integer, ForeignKey("defender.defender_id"), nullable=False, index=True)
    challenge_id = Column(Integer, ForeignKey("challenges.challenge_id"), nullable=False, index=True)
    security_level_applied = Column(String(20), nullable=False)  # 'low', 'medium', 'high', 'impossible'
    verified = Column(Boolean, default=False, nullable=False)
    timestamp = Column(DateTime, default=_utc_now_naive, nullable=False, index=True)
    score_earned = Column(Integer, default=0, nullable=False)

    # Relationships
    defender = relationship("Defender", back_populates="defenses")
    challenge = relationship("Challenge", back_populates="defenses")


class Alert(Base):
    __tablename__ = "alerts"

    alert_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    challenge_id = Column(Integer, ForeignKey("challenges.challenge_id"), nullable=True, index=True)
    alert_type = Column(String(50), nullable=False, index=True)  # e.g. 'EXPLOIT_DETECTED', 'DEFENSE_APPLIED'
    message = Column(Text, nullable=False)
    timestamp = Column(DateTime, default=_utc_now_naive, nullable=False, index=True)

    # Relationships
    challenge = relationship("Challenge", back_populates="alerts")
