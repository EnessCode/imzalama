import pytest

from app.services.pii_masker import is_valid_tckn, mask_pii


class TestTcknValidation:
    @pytest.mark.parametrize("tckn", ["10000000146", "12345678950"])
    def test_valid_tckn_passes_checksum(self, tckn: str) -> None:
        assert is_valid_tckn(tckn) is True

    @pytest.mark.parametrize(
        "tckn",
        [
            "10000000147",  # bad 11th digit
            "10000000156",  # bad 10th digit
            "01234567890",  # starts with 0
            "1234567890",  # 10 digits
            "123456789501",  # 12 digits
            "1234567895a",  # non-digit
        ],
    )
    def test_invalid_tckn_fails_checksum(self, tckn: str) -> None:
        assert is_valid_tckn(tckn) is False


class TestPiiMasking:
    def test_masks_valid_tckn_and_keeps_invalid_11_digit_number(self) -> None:
        text = "Kiracı TC: 10000000146, Sözleşme No: 10000000147"
        masked, count = mask_pii(text)
        assert masked == "Kiracı TC: [TC_NO], Sözleşme No: 10000000147"
        assert count == 1

    @pytest.mark.parametrize(
        "iban",
        [
            "TR330006100519786457841326",
            "TR33 0006 1005 1978 6457 8413 26",
            "tr33-0006-1005-1978-6457-8413-26",
        ],
    )
    def test_masks_turkish_iban_formats(self, iban: str) -> None:
        text = f"Kira ödemesi {iban} hesabına yapılacaktır."
        masked, count = mask_pii(text)
        assert masked == "Kira ödemesi [IBAN] hesabına yapılacaktır."
        assert count == 1

    def test_does_not_mask_short_iban(self) -> None:
        text = "Referans TR3300061005"
        masked, count = mask_pii(text)
        assert masked == text
        assert count == 0

    @pytest.mark.parametrize(
        "phone",
        [
            "+90 532 123 45 67",
            "+905321234567",
            "0090 532 123 45 67",
            "0532 123 45 67",
            "05321234567",
            "0 (212) 444 55 66",
            "0212-345-67-89",
            "(532) 123 45 67",
        ],
    )
    def test_masks_turkish_phone_formats(self, phone: str) -> None:
        text = f"İletişim: {phone} üzerinden sağlanır."
        masked, count = mask_pii(text)
        assert masked == "İletişim: [TELEFON] üzerinden sağlanır."
        assert count == 1

    def test_masks_email_addresses(self) -> None:
        text = "Bildirimler ali.veli+kira@ornek.com.tr adresine yapılır."
        masked, count = mask_pii(text)
        assert masked == "Bildirimler [EPOSTA] adresine yapılır."
        assert count == 1

    def test_masks_combined_contract_pii_without_double_counting(self) -> None:
        text = (
            "Kiracı TC: 12345678950\n"
            "IBAN: TR33 0006 1005 1978 6457 8413 26\n"
            "Telefon: +90 532 987 65 43\n"
            "E-posta: kiraci@example.com\n"
            "Geçersiz Referans: 99999999999"
        )
        masked, count = mask_pii(text)

        assert "[TC_NO]" in masked
        assert "[IBAN]" in masked
        assert "[TELEFON]" in masked
        assert "[EPOSTA]" in masked
        assert "12345678950" not in masked
        assert "TR33" not in masked
        assert "532 987 65 43" not in masked
        assert "kiraci@example.com" not in masked
        assert "99999999999" in masked
        assert count == 4

    def test_empty_text_returns_zero_count(self) -> None:
        masked, count = mask_pii("")
        assert masked == ""
        assert count == 0
