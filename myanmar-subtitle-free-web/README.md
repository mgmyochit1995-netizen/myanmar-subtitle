# Myanmar Subtitle Generator — Free Browser Edition

No paid API key and no backend server. The app runs Whisper ONNX in the browser using Transformers.js.

## Publish free with GitHub Pages
1. Create a **public** GitHub repository.
2. Upload the single `index.html` file to the repository root.
3. Open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select branch `main`, folder `/ (root)`, then Save.
6. Wait for GitHub Pages to publish the URL.

## Notes
- First use downloads a large Whisper model from Hugging Face. Keep the tab open.
- The audio is decoded and transcribed locally in the browser; it is not uploaded to a transcription API.
- 15–30 minute audio may exceed phone browser memory. A Mac/desktop Chrome or Edge browser is recommended.
- MP4 decoding support depends on browser and codec. If it fails, export audio to MP3/WAV and retry.
- Burmese accuracy and timestamps need human review. This is a free starter tool, not a guaranteed professional transcription service.
