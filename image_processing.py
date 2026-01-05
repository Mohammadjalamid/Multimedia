import cv2
import numpy as np


def draw_shape(image, shape , text):
    """Draws a shape on the image."""
    height, width = image.shape[:2]
    center_x = width // 2
    center_y = height // 2
    if shape == "circle":
        cv2.circle(image, (center_x, center_y), 400, (0, 255, 0), 8)
    elif shape == "square":
        cv2.rectangle(image, (center_x-50, center_y-50), (center_x+50, center_y+50), (0, 255, 0), 20)
    elif shape == "line":
        cv2.line(image, (0, 0), (width, height), (0, 255, 0), 20)
    elif shape == "text":
        cv2.putText(
            image, text, (center_x, center_y), cv2.FONT_HERSHEY_SIMPLEX, 5, (0, 255, 0), 20
        )
    return image


def scale_image(image, scale_factor):
    """Scales the image by a factor."""
    if scale_factor is None or scale_factor <= 0:
        return image
    h, w = image.shape[:2]
    new_w = int(w * scale_factor)
    new_h = int(h * scale_factor)
    return cv2.resize(image, (new_w, new_h))


def translate_image(image, tx, ty):
    """Translates the image by tx and ty."""
    rows, cols = image.shape[:2]
    M = np.float32([[1, 0, tx], [0, 1, ty]])
    return cv2.warpAffine(image, M, (cols, rows))


def crop_image(image, x, y, w, h):
    """Crops the image."""
    rows, cols = image.shape[:2]
    # Ensure crop coordinates are within bounds
    x = max(0, min(x, cols))
    y = max(0, min(y, rows))
    w = max(1, min(w, cols - x))
    h = max(1, min(h, rows - y))
    return image[y:y+h, x:x+w]


def convert_color_space(image, color_space):
    """Converts the image to the specified color space."""
    if color_space == "hsv":
        return cv2.cvtColor(image, cv2.COLOR_BGR2HSV)
    elif color_space == "rgb":
        return cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    elif color_space == "bgr":
        return image  # Already in BGR
    elif color_space == "gray":
        return cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    return image


def enhance_image(image, operation, max_value=None, c=None):
    """Applies enhancement operations to the image."""
    if operation == "histogram":
        if len(image.shape) == 2:  # Grayscale image
            return cv2.equalizeHist(image)
        else:  # Color image
            channels = cv2.split(image)
            for i in range(len(channels)):
                channels[i] = cv2.equalizeHist(channels[i])
            return cv2.merge(channels)
    elif operation == "negative":
        return 255 - image if max_value is None else max_value - image
    elif operation == "log":
        c = 255 / np.log(1 + 255) if c is None else c
        log_transformed = c * (np.log(image + 1))
        return np.uint8(log_transformed)
    return image


def smooth_image(image, filter_type, kernel_size=3, sigma=0):
    """Applies smoothing filters to the image."""
    if filter_type == "median":
        return cv2.medianBlur(image, kernel_size)
    elif filter_type == "average":
        return cv2.blur(image, (kernel_size, kernel_size))
    elif filter_type == "gaussian":
        return cv2.GaussianBlur(image, (kernel_size, kernel_size), sigma)
    return image


def detect_edges(image, edge_detector):
    """Applies edge detection to the image."""
    if len(image.shape) == 3:
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    else:
        gray = image
        
    if edge_detector == "laplacian":
        return cv2.Laplacian(gray, cv2.CV_64F)
    elif edge_detector == "difference":
        # Example: Difference of Gaussians (DoG)
        g1 = cv2.GaussianBlur(gray, (5, 5), 0)
        g2 = cv2.GaussianBlur(gray, (9, 9), 0)
        return g1 - g2
    elif edge_detector == "canny":
        return cv2.Canny(gray, 100, 200)
    elif edge_detector == "sobel":
        sobel_x = cv2.Sobel(gray, cv2.CV_64F, 1, 0, ksize=5)
        sobel_y = cv2.Sobel(gray, cv2.CV_64F, 0, 1, ksize=5)
        return cv2.magnitude(sobel_x, sobel_y)
    elif edge_detector == "prewitt":
        kernelx = np.array([[1,1,1],[0,0,0],[-1,-1,-1]])
        kernely = np.array([[-1,0,1],[-1,0,1],[-1,0,1]])
        img_prewittx = cv2.filter2D(gray, -1, kernelx)
        img_prewitty = cv2.filter2D(gray, -1, kernely)
        return img_prewittx + img_prewitty
    return image


def apply_morphology(image, operation, kernel_size=3):
    """Applies morphological operations."""
    kernel = np.ones((kernel_size, kernel_size), np.uint8)
    if operation == "erode":
        return cv2.erode(image, kernel, iterations=1)
    elif operation == "dilate":
        return cv2.dilate(image, kernel, iterations=1)
    elif operation == "open":
        return cv2.morphologyEx(image, cv2.MORPH_OPEN, kernel)
    elif operation == "close":
        return cv2.morphologyEx(image, cv2.MORPH_CLOSE, kernel)
    return image


def apply_sharpening(image):
    """Applies sharpening."""
    kernel = np.array([[-1,-1,-1], [-1,9,-1], [-1,-1,-1]])
    return cv2.filter2D(image, -1, kernel)


# ============================================
# Functions required by app.py
# ============================================

def negative_transform(image):
    """Apply negative transformation"""
    return 255 - image


def log_transform(image, c=None):
    """Apply logarithmic transformation"""
    if c is None:
        c = 255 / np.log(1 + np.max(image))
    image_float = np.float32(image)
    log_transformed = c * np.log(1 + image_float)
    return np.uint8(log_transformed)


def histogram_equalization(image):
    """Apply histogram equalization"""
    if len(image.shape) == 2:  # Grayscale
        return cv2.equalizeHist(image)
    else:  # Color
        channels = cv2.split(image)
        for i in range(len(channels)):
            channels[i] = cv2.equalizeHist(channels[i])
        return cv2.merge(channels)


def mean_filter(image, kernel_size=5):
    """Apply mean filter"""
    return cv2.blur(image, (kernel_size, kernel_size))


def gaussian_filter(image, kernel_size=5, sigma=1.0):
    """Apply Gaussian filter"""
    return cv2.GaussianBlur(image, (kernel_size, kernel_size), sigma)


def median_filter(image, kernel_size=5):
    """Apply median filter"""
    return cv2.medianBlur(image, kernel_size)


def rotate_image(image, angle):
    """Rotate image by angle"""
    (h, w) = image.shape[:2]
    center = (w // 2, h // 2)
    M = cv2.getRotationMatrix2D(center, angle, 1.0)
    return cv2.warpAffine(image, M, (w, h))


def flip_image(image, direction):
    """Flip image: 0=vertical, 1=horizontal"""
    return cv2.flip(image, direction)


def calculate_histogram(image):
    """Calculate histogram for each channel"""
    hist_data = {}
    
    # Grayscale
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    hist_gray = cv2.calcHist([gray], [0], None, [256], [0, 256])
    hist_data['gray'] = hist_gray.flatten().tolist()
    
    # Color channels
    colors = ('blue', 'green', 'red')
    for i, color in enumerate(colors):
        hist = cv2.calcHist([image], [i], None, [256], [0, 256])
        hist_data[color] = hist.flatten().tolist()
        
    return hist_data


def adjust_brightness_contrast(image, brightness=0, contrast=1.0):
    """Adjust brightness and contrast"""
    # Contrast: float 1.0 is neutral
    # Brightness: int 0 is neutral (-255 to 255 typically, but user slider is -100 to 100)
    
    # simple formula: new_image = alpha * image + beta
    # alpha = contrast, beta = brightness
    
    new_image = cv2.convertScaleAbs(image, alpha=contrast, beta=brightness)
    return new_image
