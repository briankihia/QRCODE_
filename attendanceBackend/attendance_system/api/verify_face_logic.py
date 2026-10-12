try:
    import face_recognition
except ImportError:
    face_recognition = None
import cv2
import numpy as np
import sys

def verify_installation():
    print("Checking face_recognition and dlib installation...")
    try:
        # 1. Test import
        print(f"face_recognition version: {face_recognition.__version__}")
        
        # 2. Create a dummy face-like image (or just a blank one to test processing)
        # face_recognition.face_encodings usually requires a face to be present.
        # We'll just test if it can load and call dlib functions.
        img = np.zeros((100, 100, 3), dtype=np.uint8)
        rgb_img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
        
        print("Testing face detection (expecting 0 faces)...")
        face_locations = face_recognition.face_locations(rgb_img)
        print(f"Detected {len(face_locations)} faces.")
        
        print("\nSUCCESS: face_recognition and dlib are correctly linked.")
        return True
    except Exception as e:
        print(f"\nFAILURE: {str(e)}")
        return False

if __name__ == "__main__":
    if verify_installation():
        sys.exit(0)
    else:
        sys.exit(1)
