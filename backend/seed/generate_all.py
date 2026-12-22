"""Reproducible mock HAVI data generator (REQ-DATA-01 .. REQ-DATA-05)."""

from __future__ import annotations

import json
import random
from datetime import date, timedelta
from pathlib import Path
from faker import Faker

from backend.config.loader import get_config_bundle, get_settings
from backend.repositories.db import create_havi_rw_engine
from backend.repositories.havi_models import (
    ContactPersonORM,
    CustomerAssortmentORM,
    CustomerORM,
    HaviBase,
    ProductORM,
    RoutePlanORM,
    SalesOrderLineORM,
    SalesOrderORM,
)

LOCALE_MAP = {
    "DE": "de_DE",
    "IT": "it_IT",
    "PL": "pl_PL",
    "NL": "nl_NL",
    "ES": "es_ES",
    "SE": "sv_SE",
    "UK": "en_GB",
}

PHONE_PREFIX = {
    "DE": "+49",
    "IT": "+39",
    "PL": "+48",
    "NL": "+31",
    "ES": "+34",
    "SE": "+46",
    "UK": "+44",
}


def generate_havi_data(db_path: str | None = None) -> dict[str, int]:
    bundle = get_config_bundle()
    seed_cfg = bundle.seed
    vocab = bundle.vocab
    rng = random.Random(seed_cfg.random_seed)

    target_path = Path(db_path or get_settings().havi_db_path)
    if target_path.exists():
        target_path.unlink()

    engine = create_havi_rw_engine(str(target_path))
    HaviBase.metadata.drop_all(engine)
    HaviBase.metadata.create_all(engine)

    from sqlalchemy.orm import Session

    counts = {"customers": 0, "products": 0, "route_plans": 0, "orders": 0}
    today = date.today()

    with Session(engine) as session:
        # 1. Generate Products
        base_products = vocab.get("products", [])
        all_products: list[ProductORM] = []
        langs = ["de", "it", "pl", "nl", "es", "sv", "en"]

        for idx in range(seed_cfg.products_count):
            bp = base_products[idx % len(base_products)]
            variant_num = idx // len(base_products)
            mat_num = f"MAT{10000 + idx}"
            names = {}
            for lang in langs:
                base_name = bp["names"].get(lang, bp["key"])
                names[lang] = base_name if variant_num == 0 else f"{base_name} #{variant_num + 1}"
            discontinued = (idx >= seed_cfg.products_count - 5)  # last 5 products discontinued
            prod = ProductORM(
                material_number=mat_num,
                category=bp["category"],
                unit=bp["unit"],
                pack_size=bp["pack_size"],
                temp_zone=bp["temp_zone"],
                discontinued=discontinued,
                localized_names_json=json.dumps(names, ensure_ascii=False),
            )
            session.add(prod)
            all_products.append(prod)
        counts["products"] = len(all_products)

        brand_aliases = vocab.get("brand_aliases", ["Bistro Central"])
        dc_map = vocab.get("dc_names", {})

        # 2. Generate Customers per Market
        for mkt_code in seed_cfg.markets:
            locale = LOCALE_MAP.get(mkt_code, "de_DE")
            fake = Faker(locale)
            fake.seed_instance(seed_cfg.random_seed + hash(mkt_code) % 10000)
            dcs = dc_map.get(mkt_code, [{"id": f"DC-{mkt_code}-01", "name": f"HAVI DC {mkt_code}"}])
            prefix = PHONE_PREFIX.get(mkt_code, "+49")

            shared_phone = f"{prefix} 800 5550001"
            shared_city = fake.city()
            same_name_brand = f"{rng.choice(brand_aliases)} Zentrum"

            for i in range(seed_cfg.customers_per_market):
                cust_num = f"{mkt_code}{100001 + i}"
                dc = dcs[i % len(dcs)]
                brand = rng.choice(brand_aliases)
                city = fake.city()
                street = fake.street_name()
                house_num = str(rng.randint(1, 180))
                postcode = fake.postcode()
                phone = f"{prefix} {rng.randint(100, 999)} {rng.randint(100000, 999999)}"
                active = True
                edge_tag = "single_match"
                alias = f"{brand} {city}"
                name = f"{brand} {city} GmbH" if mkt_code == "DE" else f"{brand} {city}"

                # Deliberate edge cases (REQ-DATA-02)
                if 1 <= i <= 3:
                    phone = shared_phone
                    edge_tag = "shared_phone"
                elif 4 <= i <= 6:
                    city = shared_city
                    alias = f"{brand_aliases[0]} {shared_city} {i - 3}"
                    name = f"{brand_aliases[0]} {shared_city} Filiale {i - 3}"
                    edge_tag = "same_city_similar_alias"
                elif i in (7, 8):
                    name = same_name_brand
                    alias = f"{same_name_brand} {city}"
                    edge_tag = "same_name_diff_city"
                elif 9 <= i <= 11:
                    active = False
                    edge_tag = "inactive"

                cust = CustomerORM(
                    sap_customer_number=cust_num,
                    alias=alias,
                    name=name,
                    street=street,
                    house_number=house_num,
                    postcode=postcode,
                    city=city,
                    market=mkt_code,
                    phone=phone,
                    active=active,
                    delivery_dc_id=dc["id"],
                    edge_case_tag=edge_tag,
                )
                session.add(cust)
                counts["customers"] += 1

                # Contact persons
                for c_idx in range(rng.randint(1, 2)):
                    c_name = fake.name()
                    c_role = "Restaurant Manager" if c_idx == 0 else "Shift Lead"
                    c_email = f"contact{i}_{c_idx}@{brand.lower().replace(' ', '')}.example"
                    c_mobile = f"{prefix} {rng.randint(150, 179)} {rng.randint(1000000, 9999999)}"
                    session.add(
                        ContactPersonORM(
                            customer_number=cust_num,
                            name=c_name,
                            role=c_role,
                            mobile=c_mobile,
                            email=c_email,
                        )
                    )

                # Route plan: 2 or 3 delivery days per week (Mon-Sat)
                weekdays = sorted(rng.sample([0, 1, 2, 3, 4, 5], k=rng.choice([2, 3])))
                win_start_hour = rng.choice([6, 7, 8, 9, 10])
                for wd in weekdays:
                    session.add(
                        RoutePlanORM(
                            customer_number=cust_num,
                            weekday=wd,
                            window_start=f"{win_start_hour:02d}:00",
                            window_end=f"{win_start_hour + 2:02d}:00",
                            dc_id=dc["id"],
                            route_id=f"R-{mkt_code}-{wd + 1:02d}-{(i % 10) + 1:02d}",
                            truck_slot=f"SLOT-{(i % 6) + 1}",
                        )
                    )
                    counts["route_plans"] += 1

                # Customer assortment: include ~70% of active products (so some are unlisted)
                active_prods = [p for p in all_products if not p.discontinued]
                cust_prods = rng.sample(active_prods, k=max(10, int(len(active_prods) * 0.7)))
                for p in cust_prods:
                    session.add(
                        CustomerAssortmentORM(
                            customer_number=cust_num,
                            material_number=p.material_number,
                        )
                    )

                # Sales orders (past 4 weeks + next 2 weeks)
                for p_idx in range(seed_cfg.orders_per_customer_past):
                    d_date = today - timedelta(days=rng.randint(1, 28))
                    ord_num = f"SO-{cust_num}-P{p_idx + 1}"
                    order = SalesOrderORM(
                        order_number=ord_num,
                        customer_number=cust_num,
                        delivery_date=d_date.isoformat(),
                        status="DELIVERED",
                    )
                    session.add(order)
                    for item in rng.sample(cust_prods, k=rng.randint(2, 4)):
                        session.add(
                            SalesOrderLineORM(
                                order_number=ord_num,
                                material_number=item.material_number,
                                quantity=rng.randint(1, 8),
                                unit=item.unit,
                            )
                        )
                    counts["orders"] += 1

                for f_idx in range(seed_cfg.orders_per_customer_future):
                    d_date = today + timedelta(days=rng.randint(1, 14))
                    ord_num = f"SO-{cust_num}-F{f_idx + 1}"
                    order = SalesOrderORM(
                        order_number=ord_num,
                        customer_number=cust_num,
                        delivery_date=d_date.isoformat(),
                        status=rng.choice(["OPEN", "CONFIRMED"]),
                    )
                    session.add(order)
                    for item in rng.sample(cust_prods, k=rng.randint(2, 4)):
                        session.add(
                            SalesOrderLineORM(
                                order_number=ord_num,
                                material_number=item.material_number,
                                quantity=rng.randint(1, 8),
                                unit=item.unit,
                            )
                        )
                    counts["orders"] += 1

        session.commit()
    return counts


if __name__ == "__main__":
    result = generate_havi_data()
    print(f"Generated HAVI data: {result}")
