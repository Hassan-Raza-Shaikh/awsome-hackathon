"""Check the Groq key and model from the backend's own config.   python -m scripts.smoke_groq"""
import sys

from app.config import get_settings
from app.services import ai_extractor, groq

s = get_settings()
k = s.groq_api_key
if not k:
    sys.exit("GROQ_API_KEY is empty. Put it in backend/.env as: GROQ_API_KEY=gsk_... (no quotes, no spaces)")
print(f"key: {k[:4]}…{k[-4:]} ({len(k)} chars) format {'OK' if s.groq_key_looks_valid else 'WRONG: Groq keys start with gsk_'}")
print(f"model={s.groq_model}")
try:
    data = groq.chat([{"role": "user", "content": "Say salaam in one word."}], max_tokens=20)
except groq.GroqUnavailable as e:
    sys.exit(f"Groq call failed: {e}\n(401 = wrong key, 404 = wrong GROQ_MODEL, 429 = free-tier rate limit)")
print("reply:", (data["choices"][0]["message"].get("content") or "").strip())
s.ai_primary = "groq"  # force Groq for the extraction check, even if Bedrock is configured
out = ai_extractor.extract("Ali Raza ne 500 diye aur Ahmed ne 1200 nahi 1500 ka saman liya",
                           [("Ali Raza", ["ali bhai"]), ("Ahmed Siddiqui", ["ahmed"])])
print("provider:", ai_extractor.last_provider.get(), "\nextraction:", out.model_dump_json(indent=1, by_alias=True))
print("usage:", groq.USAGE)
