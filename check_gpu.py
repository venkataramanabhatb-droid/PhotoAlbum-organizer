import dlib
print(f"Dlib version: {dlib.__version__}")
print(f"CUDA enabled: {dlib.DLIB_USE_CUDA}")
print(f"Number of GPUs: {dlib.cuda.get_num_devices()}")