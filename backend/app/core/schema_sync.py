"""Additive database schema sync.

``Base.metadata.create_all`` creates new tables but never adds a new column
to a table that already exists.  Without an explicit migration a deployed
database can drift from the ORM models, and every query that selects the
model fails at runtime (for example the Operation Manager dashboard showed
"Failed to load data" because ``bookings.payment_status`` and
``guides.trip_support`` were missing).

:func:`sync_missing_columns` compares every model table with the live
database and adds missing columns.  It is additive only:

* it never drops or alters an existing column;
* each ALTER runs in its own transaction so one bad statement cannot block
  the rest;
* a model column that is NOT NULL without a default is skipped with a
  warning (adding it would fail on existing rows).
"""

from __future__ import annotations

import logging
from typing import List

from sqlalchemy import inspect, literal
from sqlalchemy.engine import Engine
from sqlalchemy.sql.schema import Column, MetaData

logger = logging.getLogger(__name__)


def _default_sql(column: Column, dialect) -> str | None:
    """SQL literal for a column's Python/server default, if one exists."""
    default = column.default
    if default is not None and getattr(default, "is_scalar", False):
        try:
            return str(
                literal(default.arg).compile(
                    dialect=dialect, compile_kwargs={"literal_binds": True}
                )
            )
        except Exception:  # pragma: no cover - defensive
            return None
    server_default = column.server_default
    if server_default is not None:
        arg = getattr(server_default, "arg", None)
        if arg is not None:
            try:
                return str(
                    arg.compile(dialect=dialect, compile_kwargs={"literal_binds": True})
                )
            except Exception:  # pragma: no cover - defensive
                return None
    return None


def sync_missing_columns(engine: Engine, metadata: MetaData) -> List[str]:
    """Add model columns that are missing from existing database tables.

    Returns the list of ``table.column`` names that were added.  Errors are
    logged and do not stop the application from starting.
    """
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    preparer = engine.dialect.identifier_preparer
    added: List[str] = []

    for table_name, table in metadata.tables.items():
        if table_name not in existing_tables:
            continue
        try:
            existing_columns = {
                column["name"] for column in inspector.get_columns(table_name)
            }
        except Exception as exc:  # pragma: no cover - DB unavailable
            logger.warning("Schema sync could not inspect %s: %s", table_name, exc)
            continue

        for column in table.columns:
            if column.name in existing_columns:
                continue
            column_sql = f"{preparer.quote(column.name)} {column.type.compile(dialect=engine.dialect)}"
            default_sql = _default_sql(column, engine.dialect)
            if default_sql is not None:
                column_sql += f" DEFAULT {default_sql}"
            if not column.nullable and default_sql is not None:
                column_sql += " NOT NULL"
            elif not column.nullable:
                # Existing rows have no value for a NOT NULL column without a
                # default.  Add it nullable so the column exists and new rows
                # can supply it; the application still enforces the value.
                logger.warning(
                    "Schema sync adding NOT NULL column %s.%s as nullable "
                    "because it has no default",
                    table_name,
                    column.name,
                )

            statement = (
                f"ALTER TABLE {preparer.quote(table_name)} "
                f"ADD COLUMN {column_sql}"
            )
            try:
                with engine.begin() as connection:
                    connection.exec_driver_sql(statement)
                added.append(f"{table_name}.{column.name}")
                logger.info(
                    "Schema sync added column %s.%s", table_name, column.name
                )
            except Exception as exc:
                logger.error(
                    "Schema sync could not add %s.%s: %s",
                    table_name,
                    column.name,
                    exc,
                )

    return added
