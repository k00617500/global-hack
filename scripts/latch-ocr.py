"""Read one PNG or JPEG from stdin and emit English OCR results as JSON."""

import io
import json
import os
import sys

os.environ.setdefault("PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK", "True")

from PIL import Image, ImageOps


def main():
    Image.MAX_IMAGE_PIXELS = 16_000_000
    raw = sys.stdin.buffer.read(6 * 1024 * 1024 + 1)
    if len(raw) > 6 * 1024 * 1024:
        raise ValueError("Image too large")
    with Image.open(io.BytesIO(raw), formats=("PNG", "JPEG")) as source:
        if source.width * source.height > Image.MAX_IMAGE_PIXELS:
            raise ValueError("Image dimensions exceed the limit")
        image = ImageOps.exif_transpose(source).convert("RGB")
        image.thumbnail((2400, 2400))

    import numpy as np
    from paddleocr import PaddleOCR

    reader = PaddleOCR(
        device="cpu", enable_mkldnn=False,
        text_detection_model_name="PP-OCRv5_mobile_det",
        text_recognition_model_name="PP-OCRv6_medium_rec",
        use_doc_orientation_classify=False, use_doc_unwarping=False,
        use_textline_orientation=False,
    )
    bgr_image = np.asarray(image)[:, :, ::-1].copy()
    lines = [text for page in reader.predict(bgr_image) for text in page["rec_texts"]]
    print(json.dumps({"text": "\n".join(lines)[:5000]}))


if __name__ == "__main__":
    main()
