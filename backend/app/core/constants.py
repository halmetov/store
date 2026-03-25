import enum


class UserRole(str, enum.Enum):
    ADMIN = "admin"
    MANAGER = "manager"
    DRIVER = "driver"


class UnitType(str, enum.Enum):
    KG = "kg"
    PCS = "pcs"


class WarehouseType(str, enum.Enum):
    MAIN = "main"
    DRIVER = "driver"


class DocumentStatus(str, enum.Enum):
    DRAFT = "draft"
    PENDING = "pending"
    SENT = "sent"
    CONFIRMED = "confirmed"
    RECEIVED = "received"
    CLOSED = "closed"
    CANCELLED = "cancelled"


class PaymentMethod(str, enum.Enum):
    CASH = "cash"
    KASPI = "kaspi"


class PaymentType(str, enum.Enum):
    CASH = "cash"
    KASPI = "kaspi"
    DEBT = "debt"
    MIXED = "mixed"


class DocType(str, enum.Enum):
    RECEIPT = "receipt"
    TRANSFER = "transfer"
    SALE = "sale"
    RETURN = "return"
    CANCEL = "cancel"


class EntityType(str, enum.Enum):
    PURCHASE_ORDER = "purchase_order"
    SUPPLIER_DEBT = "supplier_debt"
    SALE = "sale"
    CUSTOMER_DEBT = "customer_debt"
