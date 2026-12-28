"""read_picture.py picture out.json [--models folder]
Reads a picture for Marfa without a browser: the 468 face points of the largest face, and how near everything is.

  points  [x, y, z, d] in pixels of the picture; z from the face detector (smaller is nearer), d from the depth picture (larger is nearer)
  depth   {w, h, values}: rows from the top, 0 to 999, larger is nearer, no real scale

Use it as {"op":"face","part":"Head","fit": <the file>}.

Models, both Apache-2.0. "node tools/get-reader.js --python" puts them in the folder (default: models next to this file):
  face_landmarker.task  MediaPipe Face Landmarker, https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker
  depth_small_q.onnx    Depth Anything V2 Small (the Small model only, the larger ones are not free for commercial use)
Needs: pip install mediapipe onnxruntime opencv-python-headless numpy
MediaPipe would report usage figures to Google, never the picture. This script blocks that, as the page does.
"""
import argparse, json, os

# MediaPipe reports through these settings. Port 9 of this computer answers nothing, so no report leaves it. Nothing here needs a network
for name in ('http_proxy', 'https_proxy', 'all_proxy'):
    os.environ[name] = os.environ[name.upper()] = 'http://127.0.0.1:9'
for name in ('no_proxy', 'NO_PROXY'):
    os.environ.pop(name, None)

import cv2
import numpy as np

MEAN, STD = np.array([.485, .456, .406]), np.array([.229, .224, .225])


def depth_of(rgb, session, side):
    """Depth of a picture with its long side brought to about `side`, a multiple of 14."""
    h, w = rgb.shape[:2]
    k = side / max(h, w)
    a, b = (max(1, round(x * k / 14)) * 14 for x in (h, w))
    x = cv2.resize(rgb, (b, a), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    x = ((x - MEAN) / STD).transpose(2, 0, 1)[None].astype(np.float32)
    return np.squeeze(session.run(None, {session.get_inputs()[0].name: x})[0]).astype(np.float32)


def at_points(d, box, points):
    """The depth at each face point; box is the piece of the picture that d shows."""
    x0, y0, x1, y1 = box
    u = np.clip((points[:, 0] - x0) / (x1 - x0) * d.shape[1] - .5, 0, d.shape[1] - 1).astype(np.float32)
    v = np.clip((points[:, 1] - y0) / (y1 - y0) * d.shape[0] - .5, 0, d.shape[0] - 1).astype(np.float32)
    return cv2.remap(d, u[None], v[None], cv2.INTER_LINEAR)[0]


def face_points(rgb, model):
    import mediapipe as mp
    from mediapipe.tasks import python as tasks
    from mediapipe.tasks.python import vision
    h, w = rgb.shape[:2]
    options = vision.FaceLandmarkerOptions(base_options=tasks.BaseOptions(model_asset_path=model), num_faces=4,
                                           min_face_detection_confidence=.2, min_face_presence_confidence=.2)
    found = vision.FaceLandmarker.create_from_options(options).detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb.copy()))
    faces = [np.array([[p.x * w, p.y * h, p.z * w] for p in f[:468]]) for f in found.face_landmarks]
    return max(faces, key=lambda f: np.ptp(f[:, 0]) * np.ptp(f[:, 1])) if faces else None


def read(path, models):
    rgb = cv2.cvtColor(cv2.imread(path), cv2.COLOR_BGR2RGB)
    h, w = rgb.shape[:2]
    out = {'size': [w, h]}
    net = os.path.join(models, 'depth_small_q.onnx')
    session = None
    if os.path.exists(net):
        import onnxruntime
        session = onnxruntime.InferenceSession(net)
    points = face_points(rgb, os.path.join(models, 'face_landmarker.task'))
    if points is not None:
        if session:  # the face alone, half as large again as the face, in 266 x 266: what the fit was made for
            (x0, y0), (x1, y1) = points[:, :2].min(0), points[:, :2].max(0)
            cx, cy, r = (x0 + x1) / 2, (y0 + y1) / 2, max(x1 - x0, y1 - y0) * .75
            box = [int(v) for v in (max(0, cx - r), max(0, cy - r), min(w, cx + r), min(h, cy + r))]
            crop = cv2.resize(rgb[box[1]:box[3], box[0]:box[2]], (266, 266), interpolation=cv2.INTER_AREA)
            points = np.c_[points, at_points(depth_of(crop, session, 266), box, points)]
        out['points'] = [[round(float(v), 2) for v in p] for p in points]
    if session:
        d = depth_of(rgb, session, 392)
        k = 112 / max(d.shape)
        d = cv2.resize(d, (max(1, round(d.shape[1] * k)), max(1, round(d.shape[0] * k))), interpolation=cv2.INTER_AREA)
        d = (d - d.min()) / (np.ptp(d) + 1e-9) * 999
        out['depth'] = {'w': d.shape[1], 'h': d.shape[0], 'values': [int(v) for v in d.ravel()]}
    return out


if __name__ == '__main__':
    a = argparse.ArgumentParser()
    a.add_argument('picture')
    a.add_argument('out')
    a.add_argument('--models', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'models'))
    a = a.parse_args()
    result = read(a.picture, a.models)
    json.dump(result, open(a.out, 'w'), separators=(',', ':'))
    print('face points:', len(result.get('points', [])), ' depth:', 'depth' in result)
