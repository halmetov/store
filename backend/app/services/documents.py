from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.constants import DocumentStatus, DocType
from app.models.receipt import Receipt
from app.models.return_doc import Return
from app.models.sale import Sale
from app.models.transfer import Transfer
from app.services import inventory as inv
from app.utils.validators import DocumentStatusError


async def confirm_receipt(db: AsyncSession, receipt_id: int, user_id: int) -> Receipt:
    result = await db.execute(
        select(Receipt).where(Receipt.id == receipt_id)
    )
    receipt = result.scalar_one_or_none()
    if not receipt:
        raise DocumentStatusError("Receipt not found")
    if receipt.status != DocumentStatus.DRAFT:
        raise DocumentStatusError(f"Cannot confirm receipt in status {receipt.status}")

    # Load items
    await db.refresh(receipt, ["items"])

    for item in receipt.items:
        await inv.increase_stock(
            db,
            warehouse_id=receipt.warehouse_id,
            product_id=item.product_id,
            qty=item.qty,
            doc_type=DocType.RECEIPT,
            doc_id=receipt.id,
            user_id=user_id,
            purchase_price=item.price,
        )

    receipt.status = DocumentStatus.CONFIRMED
    await db.flush()
    return receipt


async def confirm_transfer(db: AsyncSession, transfer_id: int, user_id: int) -> Transfer:
    result = await db.execute(
        select(Transfer).where(Transfer.id == transfer_id)
    )
    transfer = result.scalar_one_or_none()
    if not transfer:
        raise DocumentStatusError("Transfer not found")
    if transfer.status != DocumentStatus.DRAFT:
        raise DocumentStatusError(f"Cannot confirm transfer in status {transfer.status}")

    await db.refresh(transfer, ["items"])

    # Stock already deducted from main on creation.
    # On confirm (driver accepts), only increase stock in driver warehouse.
    for item in transfer.items:
        await inv.increase_stock(
            db,
            warehouse_id=transfer.to_warehouse_id,
            product_id=item.product_id,
            qty=item.qty,
            doc_type=DocType.TRANSFER,
            doc_id=transfer.id,
            user_id=user_id,
        )

    transfer.status = DocumentStatus.CONFIRMED
    await db.flush()
    return transfer


async def confirm_sale(db: AsyncSession, sale_id: int, user_id: int) -> Sale:
    result = await db.execute(select(Sale).where(Sale.id == sale_id))
    sale = result.scalar_one_or_none()
    if not sale:
        raise DocumentStatusError("Sale not found")
    if sale.status != DocumentStatus.DRAFT:
        raise DocumentStatusError(f"Cannot confirm sale in status {sale.status}")

    await db.refresh(sale, ["items"])

    for item in sale.items:
        await inv.decrease_stock(
            db,
            warehouse_id=sale.warehouse_id,
            product_id=item.product_id,
            qty=item.qty,
            doc_type=DocType.SALE,
            doc_id=sale.id,
            user_id=user_id,
        )

    sale.status = DocumentStatus.CONFIRMED
    await db.flush()
    return sale


async def confirm_return(db: AsyncSession, return_id: int, user_id: int) -> Return:
    result = await db.execute(select(Return).where(Return.id == return_id))
    ret = result.scalar_one_or_none()
    if not ret:
        raise DocumentStatusError("Return not found")
    if ret.status != DocumentStatus.DRAFT:
        raise DocumentStatusError(f"Cannot confirm return in status {ret.status}")

    await db.refresh(ret, ["items"])

    for item in ret.items:
        await inv.move_stock(
            db,
            from_warehouse_id=ret.from_warehouse_id,
            to_warehouse_id=ret.to_warehouse_id,
            product_id=item.product_id,
            qty=item.qty,
            doc_type=DocType.RETURN,
            doc_id=ret.id,
            user_id=user_id,
        )

    ret.status = DocumentStatus.CONFIRMED
    await db.flush()
    return ret


async def cancel_receipt(db: AsyncSession, receipt_id: int, user_id: int) -> Receipt:
    result = await db.execute(select(Receipt).where(Receipt.id == receipt_id))
    receipt = result.scalar_one_or_none()
    if not receipt:
        raise DocumentStatusError("Receipt not found")
    if receipt.status == DocumentStatus.CANCELLED:
        raise DocumentStatusError("Already cancelled")

    if receipt.status == DocumentStatus.CONFIRMED:
        await db.refresh(receipt, ["items"])
        for item in receipt.items:
            await inv.decrease_stock(
                db,
                warehouse_id=receipt.warehouse_id,
                product_id=item.product_id,
                qty=item.qty,
                doc_type=DocType.CANCEL,
                doc_id=receipt.id,
                user_id=user_id,
            )

    receipt.status = DocumentStatus.CANCELLED
    await db.flush()
    return receipt


async def cancel_transfer(db: AsyncSession, transfer_id: int, user_id: int) -> Transfer:
    result = await db.execute(select(Transfer).where(Transfer.id == transfer_id))
    transfer = result.scalar_one_or_none()
    if not transfer:
        raise DocumentStatusError("Transfer not found")
    if transfer.status == DocumentStatus.CANCELLED:
        raise DocumentStatusError("Already cancelled")

    await db.refresh(transfer, ["items"])

    if transfer.status == DocumentStatus.DRAFT:
        # Stock was deducted from main on creation → return it
        for item in transfer.items:
            await inv.increase_stock(
                db,
                warehouse_id=transfer.from_warehouse_id,
                product_id=item.product_id,
                qty=item.qty,
                doc_type=DocType.CANCEL,
                doc_id=transfer.id,
                user_id=user_id,
            )
    elif transfer.status == DocumentStatus.CONFIRMED:
        # Driver already received goods → decrease driver, increase main
        for item in transfer.items:
            await inv.decrease_stock(
                db,
                warehouse_id=transfer.to_warehouse_id,
                product_id=item.product_id,
                qty=item.qty,
                doc_type=DocType.CANCEL,
                doc_id=transfer.id,
                user_id=user_id,
            )
            await inv.increase_stock(
                db,
                warehouse_id=transfer.from_warehouse_id,
                product_id=item.product_id,
                qty=item.qty,
                doc_type=DocType.CANCEL,
                doc_id=transfer.id,
                user_id=user_id,
            )

    transfer.status = DocumentStatus.CANCELLED
    await db.flush()
    return transfer


async def cancel_sale(db: AsyncSession, sale_id: int, user_id: int) -> Sale:
    result = await db.execute(select(Sale).where(Sale.id == sale_id))
    sale = result.scalar_one_or_none()
    if not sale:
        raise DocumentStatusError("Sale not found")
    if sale.status == DocumentStatus.CANCELLED:
        raise DocumentStatusError("Already cancelled")

    if sale.status == DocumentStatus.CONFIRMED:
        await db.refresh(sale, ["items"])
        for item in sale.items:
            await inv.increase_stock(
                db,
                warehouse_id=sale.warehouse_id,
                product_id=item.product_id,
                qty=item.qty,
                doc_type=DocType.CANCEL,
                doc_id=sale.id,
                user_id=user_id,
            )

    sale.status = DocumentStatus.CANCELLED
    await db.flush()
    return sale
