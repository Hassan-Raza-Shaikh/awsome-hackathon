"""Voice-note storage in Amazon S3 (private bucket, short-lived pre-signed URLs).
Falls back to a local folder when S3_BUCKET is not set, so dev works offline."""
import uuid
from datetime import datetime, timezone
from pathlib import Path

from app.config import REPO_ROOT, get_settings

LOCAL_DIR = REPO_ROOT / "backend" / "uploads"
EXT = {"audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/x-m4a": "m4a",
       "audio/m4a": "m4a", "audio/mpeg": "mp3", "audio/wav": "wav", "audio/x-wav": "wav",
       "audio/wave": "wav", "video/webm": "webm"}


def _s3():
    import boto3

    s = get_settings()
    return boto3.Session(profile_name=s.aws_profile or None, region_name=s.aws_region).client("s3")


def new_key(content_type: str) -> str:
    ext = EXT.get((content_type or "").split(";")[0].strip(), "bin")
    d = datetime.now(timezone.utc)
    return f"voice/{d:%Y/%m/%d}/{uuid.uuid4()}.{ext}"


def put_audio(data: bytes, content_type: str) -> str:
    key = new_key(content_type)
    bucket = get_settings().s3_bucket
    if bucket:
        _s3().put_object(Bucket=bucket, Key=key, Body=data,
                         ContentType=(content_type or "application/octet-stream").split(";")[0],
                         ServerSideEncryption="AES256")
    else:
        path = LOCAL_DIR / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return key


def presign(key: str, expires_s: int = 300) -> str | None:
    bucket = get_settings().s3_bucket
    if not bucket:
        return None
    return _s3().generate_presigned_url("get_object", Params={"Bucket": bucket, "Key": key},
                                        ExpiresIn=expires_s)


def local_path(key: str) -> Path | None:
    p = (LOCAL_DIR / key).resolve()
    if LOCAL_DIR.resolve() in p.parents and p.exists():
        return p
    return None
