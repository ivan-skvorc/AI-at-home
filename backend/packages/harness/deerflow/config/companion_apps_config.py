"""Addresses of the two companion apps on the welcome screen (fork feature).

An empty chat offers Stockton (the news app) and Frontal Robotomy (the training
app) as buttons that open the app's own page in a new tab. An app without an
address has no button, so an install that sets nothing looks as before. The
apps stay separate: nothing here calls them or passes them a credential.
"""

import logging
import os

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, TypeAdapter, field_validator

logger = logging.getLogger(__name__)

MAX_ADDRESS_CHARS = 2048

#: Reads an address as a browser does, which urlsplit does not: a host such as
#: 192.168.1.300 is refused here instead of losing its button without a word.
_WEB_ADDRESS = TypeAdapter(HttpUrl)

#: Each address can also come from .env, which outlives a config.yaml that is
#: rebuilt from the example. A set variable replaces the value in the file.
ENV_VARS = {
    "stockton_url": "DEER_FLOW_STOCKTON_URL",
    "frontal_robotomy_url": "DEER_FLOW_FRONTAL_ROBOTOMY_URL",
}

#: Variables whose bad value was logged. The value is read on every request.
_reported: set[str] = set()


def _clean_address(value: str) -> str:
    """Return the trimmed address, or raise ``ValueError`` when a browser must not open it."""
    value = value.strip()
    if not value:
        return ""
    try:
        url = _WEB_ADDRESS.validate_python(value)
        usable = not (url.username or url.password)
    except ValueError:
        usable = False
    # HttpUrl repairs what these two refuse, but the page gets the text as written,
    # and there a browser can take http:host for a path of the page it is on.
    if not value.lower().startswith(("http://", "https://")) or any(c.isspace() for c in value):
        usable = False
    if not usable or len(value) > MAX_ADDRESS_CHARS:
        raise ValueError(f"must be an http or https address with a valid host, no user name or password, and at most {MAX_ADDRESS_CHARS} characters")
    return value


class CompanionAppsConfig(BaseModel):
    """Where the welcome screen's two buttons lead (``companion_apps:``)."""

    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)

    stockton_url: str = Field(default="", description="Address of the Stockton news app as your browser reaches it. Empty hides its button. DEER_FLOW_STOCKTON_URL overrides it.")
    frontal_robotomy_url: str = Field(default="", description="Address of the Frontal Robotomy training app as your browser reaches it. Empty hides its button. DEER_FLOW_FRONTAL_ROBOTOMY_URL overrides it.")

    @field_validator("stockton_url", "frontal_robotomy_url", mode="before")
    @classmethod
    def _blank_is_empty(cls, value: object) -> object:
        return "" if value is None else value

    @field_validator("stockton_url", "frontal_robotomy_url")
    @classmethod
    def _validate_address(cls, value: str) -> str:
        return _clean_address(value)


def companion_app_addresses(config: CompanionAppsConfig) -> dict[str, str | None]:
    """The address of each app after the environment's say; ``None`` hides its button.

    A bad value in the environment hides the button rather than failing the
    request or falling back to an address the operator meant to replace.
    """
    addresses: dict[str, str | None] = {}
    for field, variable in ENV_VARS.items():
        value = getattr(config, field)
        override = os.environ.get(variable, "").strip()
        if override:
            try:
                value = _clean_address(override)
            except ValueError as error:
                value = ""
                if variable not in _reported:
                    _reported.add(variable)
                    logger.warning("%s is ignored and its button on the welcome screen is hidden: it %s.", variable, error)
        addresses[field] = value or None
    return addresses
