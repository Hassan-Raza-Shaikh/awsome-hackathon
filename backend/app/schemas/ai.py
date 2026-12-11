"""The Bedrock tool contract (docs/05). The pydantic model mirrors TOOL_SCHEMA exactly."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

TxnType = Literal["CREDIT", "PAYMENT", "ADJUSTMENT", "UNKNOWN"]
ClarificationReason = Literal[
    "DIRECTION_UNCLEAR", "AMOUNT_MISSING", "AMOUNT_UNCLEAR", "CUSTOMER_UNCLEAR",
    "BALANCE_STATEMENT_NOT_TXN", "CORRECTION_OF_PAST_ENTRY", "OTHER",
]


class SelfCorrection(BaseModel):
    model_config = ConfigDict(extra="forbid")
    from_: int = Field(alias="from")
    to: int

    def as_dict(self) -> dict:
        return {"from": self.from_, "to": self.to}


class AIItem(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)
    customer_mention: str
    type: TxnType
    direction: Literal["INCREASE", "DECREASE"] | None = None
    amount: int | None = None
    self_correction: SelfCorrection | None = None
    note: str | None = Field(default=None, max_length=120)
    needs_clarification: bool
    clarification_reason: ClarificationReason | None = None
    evidence: str


class AIOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    transactions: list[AIItem] = Field(max_length=10)
    unparsed: list[str]


TOOL_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["transactions", "unparsed"],
    "properties": {
        "transactions": {
            "type": "array",
            "maxItems": 10,
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["customer_mention", "type", "amount", "needs_clarification", "evidence"],
                "properties": {
                    "customer_mention": {"type": "string", "description": "Name exactly as said in the message"},
                    "type": {"type": "string", "enum": ["CREDIT", "PAYMENT", "ADJUSTMENT", "UNKNOWN"]},
                    "direction": {"type": ["string", "null"], "enum": ["INCREASE", "DECREASE", None]},
                    "amount": {"type": ["integer", "null"],
                               "description": "Final amount in whole PKR after any self-correction; null if not stated"},
                    "self_correction": {
                        "type": ["object", "null"],
                        "properties": {"from": {"type": "integer"}, "to": {"type": "integer"}},
                    },
                    "note": {"type": ["string", "null"], "maxLength": 120},
                    "needs_clarification": {"type": "boolean"},
                    "clarification_reason": {
                        "type": ["string", "null"],
                        "enum": ["DIRECTION_UNCLEAR", "AMOUNT_MISSING", "AMOUNT_UNCLEAR", "CUSTOMER_UNCLEAR",
                                 "BALANCE_STATEMENT_NOT_TXN", "CORRECTION_OF_PAST_ENTRY", "OTHER", None],
                    },
                    "evidence": {"type": "string", "description": "The exact span of the message this came from"},
                },
            },
        },
        "unparsed": {"type": "array", "items": {"type": "string"},
                     "description": "Parts of the message that were not transactions"},
    },
}
