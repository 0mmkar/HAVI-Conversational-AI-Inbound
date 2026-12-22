"""SQLAlchemy 2.x models for HAVI read-copy database (havi_data.db, REQ-TECH-03, REQ-DATA-02..05)."""

from __future__ import annotations

from sqlalchemy import Boolean, ForeignKey, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class HaviBase(DeclarativeBase):
    pass


class CustomerORM(HaviBase):
    __tablename__ = "customers"

    sap_customer_number: Mapped[str] = mapped_column(String(32), primary_key=True)
    alias: Mapped[str] = mapped_column(String(128), index=True)
    name: Mapped[str] = mapped_column(String(255), index=True)
    street: Mapped[str] = mapped_column(String(255))
    house_number: Mapped[str] = mapped_column(String(32))
    postcode: Mapped[str] = mapped_column(String(32))
    city: Mapped[str] = mapped_column(String(128), index=True)
    market: Mapped[str] = mapped_column(String(4), index=True)
    phone: Mapped[str] = mapped_column(String(64), index=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    delivery_dc_id: Mapped[str] = mapped_column(String(32))
    edge_case_tag: Mapped[str | None] = mapped_column(String(64), nullable=True)

    contacts: Mapped[list["ContactPersonORM"]] = relationship(
        back_populates="customer", cascade="all, delete-orphan"
    )
    route_plans: Mapped[list["RoutePlanORM"]] = relationship(
        back_populates="customer", cascade="all, delete-orphan"
    )


class ContactPersonORM(HaviBase):
    __tablename__ = "contact_persons"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_number: Mapped[str] = mapped_column(
        String(32), ForeignKey("customers.sap_customer_number"), index=True
    )
    name: Mapped[str] = mapped_column(String(128))
    role: Mapped[str] = mapped_column(String(64))
    mobile: Mapped[str] = mapped_column(String(64))
    email: Mapped[str] = mapped_column(String(128))

    customer: Mapped["CustomerORM"] = relationship(back_populates="contacts")


class RoutePlanORM(HaviBase):
    __tablename__ = "route_plans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_number: Mapped[str] = mapped_column(
        String(32), ForeignKey("customers.sap_customer_number"), index=True
    )
    weekday: Mapped[int] = mapped_column(Integer)  # 0=Mon .. 6=Sun
    window_start: Mapped[str] = mapped_column(String(8))  # HH:MM
    window_end: Mapped[str] = mapped_column(String(8))  # HH:MM
    dc_id: Mapped[str] = mapped_column(String(32))
    route_id: Mapped[str] = mapped_column(String(32))
    truck_slot: Mapped[str] = mapped_column(String(32))

    customer: Mapped["CustomerORM"] = relationship(back_populates="route_plans")


class ProductORM(HaviBase):
    __tablename__ = "products"

    material_number: Mapped[str] = mapped_column(String(32), primary_key=True)
    category: Mapped[str] = mapped_column(String(64))
    unit: Mapped[str] = mapped_column(String(32))
    pack_size: Mapped[str] = mapped_column(String(64))
    temp_zone: Mapped[str] = mapped_column(String(32))
    discontinued: Mapped[bool] = mapped_column(Boolean, default=False)
    localized_names_json: Mapped[str] = mapped_column(Text)


class CustomerAssortmentORM(HaviBase):
    __tablename__ = "customer_assortment"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_number: Mapped[str] = mapped_column(
        String(32), ForeignKey("customers.sap_customer_number"), index=True
    )
    material_number: Mapped[str] = mapped_column(
        String(32), ForeignKey("products.material_number"), index=True
    )


class SalesOrderORM(HaviBase):
    __tablename__ = "sales_orders"

    order_number: Mapped[str] = mapped_column(String(32), primary_key=True)
    customer_number: Mapped[str] = mapped_column(
        String(32), ForeignKey("customers.sap_customer_number"), index=True
    )
    delivery_date: Mapped[str] = mapped_column(String(16), index=True)  # YYYY-MM-DD
    status: Mapped[str] = mapped_column(String(32))  # OPEN, CONFIRMED, DELIVERED

    lines: Mapped[list["SalesOrderLineORM"]] = relationship(
        back_populates="order", cascade="all, delete-orphan"
    )


class SalesOrderLineORM(HaviBase):
    __tablename__ = "sales_order_lines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_number: Mapped[str] = mapped_column(
        String(32), ForeignKey("sales_orders.order_number"), index=True
    )
    material_number: Mapped[str] = mapped_column(String(32), ForeignKey("products.material_number"))
    quantity: Mapped[int] = mapped_column(Integer)
    unit: Mapped[str] = mapped_column(String(32))

    order: Mapped["SalesOrderORM"] = relationship(back_populates="lines")
