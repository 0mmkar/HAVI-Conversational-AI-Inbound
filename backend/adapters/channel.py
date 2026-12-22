"""Voice-ready ChannelAdapter layer (REQ-ARCH-03)."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any


@dataclass
class ChannelTurnInput:
    interaction_id: str
    text: str
    metadata: dict[str, Any]


@dataclass
class ChannelTurnOutput:
    interaction_id: str
    text: str
    state: str
    ended: bool
    metadata: dict[str, Any]


class ChannelAdapter(ABC):
    """Channel abstraction so voice (STT/TTS) can be plugged in without touching orchestrator logic."""

    @abstractmethod
    def receive_user_turn(self, raw_input: Any) -> ChannelTurnInput:
        """Normalize incoming channel payload into text + metadata."""

    @abstractmethod
    def send_agent_turn(self, output: ChannelTurnOutput) -> Any:
        """Format outgoing agent turn for the specific channel."""


class TextChannelAdapter(ChannelAdapter):
    """Implemented text-chat channel simulating an inbound voice call."""

    def receive_user_turn(self, raw_input: dict[str, Any]) -> ChannelTurnInput:
        return ChannelTurnInput(
            interaction_id=raw_input["interaction_id"],
            text=str(raw_input.get("text", "")).strip(),
            metadata=raw_input.get("metadata", {}),
        )

    def send_agent_turn(self, output: ChannelTurnOutput) -> dict[str, Any]:
        return {
            "interaction_id": output.interaction_id,
            "text": output.text,
            "state": output.state,
            "ended": output.ended,
            "metadata": output.metadata,
        }


class VoiceChannelAdapter(ChannelAdapter):
    """Documented stub for future speech-to-text (STT) / text-to-speech (TTS) voice channel."""

    def receive_user_turn(self, raw_input: Any) -> ChannelTurnInput:
        raise NotImplementedError("VoiceChannelAdapter (STT) is out of scope for Phase 1.")

    def send_agent_turn(self, output: ChannelTurnOutput) -> Any:
        raise NotImplementedError("VoiceChannelAdapter (TTS) is out of scope for Phase 1.")
