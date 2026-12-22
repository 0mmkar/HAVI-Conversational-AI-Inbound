"""Seed data sanity and referential integrity validator (REQ-DATA-08)."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.config.loader import get_config_bundle
from backend.repositories.db import create_havi_ro_engine
from backend.repositories.havi_models import (
    CustomerAssortmentORM,
    CustomerORM,
    ProductORM,
    RoutePlanORM,
    SalesOrderLineORM,
    SalesOrderORM,
)


def validate_havi_seed(db_path: str | None = None) -> None:
    bundle = get_config_bundle()
    engine = create_havi_ro_engine(db_path)

    with Session(engine) as session:
        for mkt in bundle.seed.markets:
            total = session.scalar(
                select(func.count()).select_from(CustomerORM).where(CustomerORM.market == mkt)
            )
            assert total == bundle.seed.customers_per_market, (
                f"Expected {bundle.seed.customers_per_market} customers in {mkt}, got {total}"
            )

            # Edge cases
            for tag in ("single_match", "shared_phone", "same_city_similar_alias", "same_name_diff_city", "inactive"):
                cnt = session.scalar(
                    select(func.count())
                    .select_from(CustomerORM)
                    .where(CustomerORM.market == mkt, CustomerORM.edge_case_tag == tag)
                )
                assert cnt and cnt > 0, f"Missing edge case '{tag}' in market {mkt}"

        # Discontinued products exist
        disc_cnt = session.scalar(
            select(func.count()).select_from(ProductORM).where(ProductORM.discontinued.is_(True))
        )
        assert disc_cnt and disc_cnt > 0, "Expected at least one discontinued product"

        # Referential integrity checks
        orphan_rp = session.scalar(
            select(func.count())
            .select_from(RoutePlanORM)
            .where(~RoutePlanORM.customer_number.in_(select(CustomerORM.sap_customer_number)))
        )
        assert orphan_rp == 0, f"Found {orphan_rp} orphan route plans"

        orphan_assort = session.scalar(
            select(func.count())
            .select_from(CustomerAssortmentORM)
            .where(~CustomerAssortmentORM.material_number.in_(select(ProductORM.material_number)))
        )
        assert orphan_assort == 0, f"Found {orphan_assort} orphan assortment rows"

        orphan_lines = session.scalar(
            select(func.count())
            .select_from(SalesOrderLineORM)
            .where(~SalesOrderLineORM.order_number.in_(select(SalesOrderORM.order_number)))
        )
        assert orphan_lines == 0, f"Found {orphan_lines} orphan sales order lines"


if __name__ == "__main__":
    validate_havi_seed()
    print("HAVI seed validation PASSED.")
