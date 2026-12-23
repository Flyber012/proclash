#!/usr/bin/env python3
"""EMVCo PIX BR Code (Copia e Cola) and QR Code PNG generator."""

import base64
import io
import qrcode


def _tlv(tag: str, value: str) -> str:
    return f"{tag}{len(value):02d}{value}"


def _crc16_ccitt(payload: str) -> str:
    crc = 0xFFFF
    for b in payload.encode("utf-8"):
        crc ^= b << 8
        for _ in range(8):
            if crc & 0x8000:
                crc = ((crc << 1) ^ 0x1021) & 0xFFFF
            else:
                crc = (crc << 1) & 0xFFFF
    return f"{crc:04X}"


def build_pix_brcode(amount_cents: int, txid: str, pix_key: str = "pix@proclash.gg", merchant: str = "PROCLASH ARENA", city: str = "SAO PAULO") -> str:
    """Build an authentic BR Code EMVCo PIX string with valid CRC16-CCITT checksum."""
    clean_txid = "".join(ch for ch in txid if ch.isalnum())[:25] or "PROCLASH"
    amount_str = f"{amount_cents / 100:.2f}"
    merchant_info = _tlv("00", "br.gov.bcb.pix") + _tlv("01", pix_key)
    additional = _tlv("05", clean_txid)

    payload_no_crc = (
        _tlv("00", "01")
        + _tlv("26", merchant_info)
        + _tlv("52", "0000")
        + _tlv("53", "986")
        + _tlv("54", amount_str)
        + _tlv("58", "BR")
        + _tlv("59", merchant[:25])
        + _tlv("60", city[:15])
        + _tlv("62", additional)
        + "6304"
    )
    return payload_no_crc + _crc16_ccitt(payload_no_crc)


def render_qr_data_url(text: str) -> str:
    """Render QR code PNG as a base64 data URI."""
    qr = qrcode.QRCode(version=None, error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=8, border=2)
    qr.add_data(text)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#07101f", back_color="#ffffff").convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{b64}"
