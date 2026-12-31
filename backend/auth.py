import threading
import bcrypt

_BCRYPT_SEMAPHORE = threading.BoundedSemaphore(8)

DUMMY_PASSWORD_HASH: str = bcrypt.hashpw(
    b"cyberforge-dummy-timing-guard-password",
    bcrypt.gensalt(rounds=12),
).decode("utf-8")


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt (12 rounds) bounded by a CPU semaphore."""
    pw_bytes = password.encode("utf-8")
    if len(pw_bytes) > 72:
        raise ValueError("Password must be at most 72 bytes in UTF-8")
    with _BCRYPT_SEMAPHORE:
        return bcrypt.hashpw(pw_bytes, bcrypt.gensalt(rounds=12)).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plaintext password against a stored bcrypt hash with constant-cost >72B defense."""
    pw_bytes = (plain_password or "").encode("utf-8")
    if len(pw_bytes) > 72:
        dummy_verify_password(plain_password)
        return False
    try:
        with _BCRYPT_SEMAPHORE:
            return bcrypt.checkpw(pw_bytes, hashed_password.encode("utf-8"))
    except ValueError:
        return False


def dummy_verify_password(plain_password: str) -> None:
    """Run a constant-cost dummy bcrypt check when an account does not exist."""
    try:
        pw_bytes = (plain_password or "").encode("utf-8")[:72]
        with _BCRYPT_SEMAPHORE:
            bcrypt.checkpw(pw_bytes, DUMMY_PASSWORD_HASH.encode("utf-8"))
    except ValueError:
        pass
