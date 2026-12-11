"""B1: check Bedrock from the backend's own config.   python -m scripts.smoke_bedrock"""
from app.config import get_settings
from app.services import ai_extractor, bedrock

s = get_settings()
print(f"region={s.aws_region} model={s.bedrock_model_id or '(BEDROCK_MODEL_ID not set)'}")
resp = bedrock.converse(messages=[{"role": "user", "content": [{"text": "Say salaam in one word."}]}],
                        inferenceConfig={"maxTokens": 20, "temperature": 0})
print("reply:", resp["output"]["message"]["content"][0]["text"].strip())
out = ai_extractor.extract("Ali Raza ne 500 diye aur Ahmed ne 1200 nahi 1500 ka saman liya",
                           [("Ali Raza", ["ali bhai"]), ("Ahmed Siddiqui", ["ahmed"])])
print("extraction:", out.model_dump_json(indent=1, by_alias=True))
print("usage:", bedrock.USAGE)
