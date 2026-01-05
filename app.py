from flask import Flask, request, jsonify
from flask_cors import CORS  # استيراد CORS
import cv2
import numpy as np
import base64
from image_processing import (
    negative_transform,
    log_transform,
    histogram_equalization,
    mean_filter,
    gaussian_filter,
    median_filter,
    rotate_image,
    flip_image,
    calculate_histogram,
    adjust_brightness_contrast,
    detect_edges,
    apply_morphology,
    apply_sharpening,
    scale_image,
    translate_image,
    crop_image,
)

app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": "*"}})  # تمكين CORS لجميع الطلبات من جميع المصادر


@app.route("/process-image", methods=["POST"])
def process_image():
    try:
        if "image" not in request.files:
            return jsonify({"error": "No image provided"}), 400

        file = request.files["image"]
        if file.filename == "":
            return jsonify({"error": "No image selected"}), 400

        # قراءة الصورة
        file_data = file.read()
        if not file_data:
            return jsonify({"error": "Empty image file"}), 400
        
        image = cv2.imdecode(np.frombuffer(file_data, np.uint8), cv2.IMREAD_COLOR)
        
        if image is None:
            return jsonify({"error": "Failed to decode image. Please ensure the file is a valid image format."}), 400

        # Get operation type (support both 'type' and 'operation' keys)
        op_type = request.form.get("type") or request.form.get("operation")
        
        angle = request.form.get("angle")
        if angle:
            try:
                angle = float(angle)
            except (ValueError, TypeError):
                angle = None

        if op_type == "mean":
            image = mean_filter(image)
        elif op_type == "gaussian":
            image = gaussian_filter(image)
        elif op_type == "median":
            image = median_filter(image)
        elif op_type == "negative":
            image = negative_transform(image)
        elif op_type == "log":
            image = log_transform(image)
        elif op_type == "histogram":
            image = histogram_equalization(image)
        elif op_type == "histogram_data":
            # Return histogram data without modifying image
            hist_data = calculate_histogram(image)
            return jsonify({"histogram": hist_data})
        elif op_type == "brightness_contrast":
            brightness = request.form.get("brightness")
            contrast = request.form.get("contrast")
            try:
                brightness = int(float(brightness)) if brightness else 0
                contrast = float(contrast) if contrast else 1.0
                image = adjust_brightness_contrast(image, brightness, contrast)
            except (ValueError, TypeError):
                pass
        elif op_type == "rotate":
            if angle is not None:
                image = rotate_image(image, angle)
        elif op_type == "flip_horizontal":
            image = flip_image(image, 1)
        elif op_type == "flip_vertical":
            image = flip_image(image, 0)
        elif op_type == "scale":
            scale_factor = request.form.get("scale_factor")
            if scale_factor:
                try:
                    scale_factor = float(scale_factor)
                    image = scale_image(image, scale_factor)
                except (ValueError, TypeError):
                    pass
        elif op_type == "translate":
            tx = request.form.get("tx")
            ty = request.form.get("ty")
            try:
                tx = int(tx) if tx else 0
                ty = int(ty) if ty else 0
                image = translate_image(image, tx, ty)
            except (ValueError, TypeError):
                pass
        elif op_type == "crop":
            crop_x = request.form.get("crop_x")
            crop_y = request.form.get("crop_y")
            crop_width = request.form.get("crop_width")
            crop_height = request.form.get("crop_height")
            try:
                crop_x = int(float(crop_x)) if crop_x else 0
                crop_y = int(float(crop_y)) if crop_y else 0
                crop_width = int(float(crop_width)) if crop_width else 0
                crop_height = int(float(crop_height)) if crop_height else 0
                
                image = crop_image(image, crop_x, crop_y, crop_width, crop_height)
            except (ValueError, TypeError) as e:
                print(f"Crop error: {e}")
                pass
        elif op_type in ["sobel", "laplacian", "canny", "prewitt"]:
            image = detect_edges(image, op_type)
        elif op_type in ["erode", "dilate", "open", "close"]:
            image = apply_morphology(image, op_type)
        elif op_type == "sharpen":
            image = apply_sharpening(image)

        # تحويل الصورة إلى base64
        _, img_encoded = cv2.imencode(".jpg", image)
        img_base64 = base64.b64encode(img_encoded).decode("utf-8")

        return jsonify({"image": f"data:image/jpeg;base64,{img_base64}"})

    except Exception as e:
        import traceback
        error_msg = str(e)
        print("Error:", error_msg)
        print("Traceback:", traceback.format_exc())
        return jsonify({"error": error_msg}), 500


if __name__ == "__main__":
    app.run(debug=True)
