import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2';

// Browser-side inference: no API key and no transcription server.
env.allowLocalModels = false;
env.useBrowserCache = true;

const $ = (id) => document.getElementById(id);
const fileInput = $('file');
const runButton = $('run');
const status = $('status');
const bar = $('bar');
const resultBox = $('result');
const srtBox = $('srt');
let outputName = 'myanmar-subtitles.srt';

function srtTime(seconds) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const milli = ms % 1000;
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')},${String(milli).padStart(3,'0')}`;
}

function toSrt(chunks) {
  return chunks.map((chunk, i) => {
    const [start, end] = chunk.timestamp || [0, 0];
    const text = (chunk.text || '').trim();
    return `${i+1}\n${srtTime(start)} --> ${srtTime(end ?? start+2)}\n${text}`;
  }).filter(Boolean).join('\n\n') + '\n';
}

async function decodeAudio(file) {
  const url = URL.createObjectURL(file);
  const audio = document.createElement('audio');
  audio.src = url;
  await new Promise((resolve, reject) => {
    audio.onloadedmetadata = resolve;
    audio.onerror = () => reject(new Error('ဒီအသံဖိုင် format ကို Browser က မဖတ်နိုင်ပါ။ MP3 သို့ WAV ပြောင်းပြီး စမ်းပါ။'));
  });
  const duration = audio.duration;
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('အသံကြာချိန်ကို မဖတ်နိုင်ပါ။');
  // Decode via Web Audio. AudioContext limits vary by browser/device.
  const ctx = new AudioContext({ sampleRate: 16000 });
  const raw = await file.arrayBuffer();
  const decoded = await ctx.decodeAudioData(raw);
  const channel = decoded.numberOfChannels > 1
    ? decoded.getChannelData(0).map((v, i) => (v + decoded.getChannelData(1)[i]) / 2)
    : decoded.getChannelData(0);
  const targetLength = Math.ceil(channel.length * 16000 / decoded.sampleRate);
  const mono16k = new Float32Array(targetLength);
  const ratio = decoded.sampleRate / 16000;
  for (let i = 0; i < targetLength; i++) {
    const pos = i * ratio, left = Math.floor(pos), frac = pos - left;
    const a = channel[Math.min(left, channel.length - 1)];
    const b = channel[Math.min(left + 1, channel.length - 1)];
    mono16k[i] = a + (b - a) * frac;
  }
  await ctx.close();
  URL.revokeObjectURL(url);
  return { audio: mono16k, duration };
}

runButton.addEventListener('click', async () => {
  const file = fileInput.files?.[0];
  if (!file) { status.textContent = 'အသံ/ဗီဒီယိုဖိုင် အရင်ရွေးပါ။'; return; }
  runButton.disabled = true;
  resultBox.hidden = true;
  bar.style.width = '0%';
  try {
    status.textContent = 'AI Model ကို ပြင်ဆင်နေပါတယ်။ ပထမဆုံးအကြိမ် Model Download လုပ်ရနိုင်ပါတယ်…';
    const modelId = $('model').value;
    const transcriber = await pipeline('automatic-speech-recognition', modelId, {
      progress_callback: (p) => {
        if (p.status === 'progress' && p.total) {
          const pct = Math.round(p.loaded / p.total * 100);
          status.textContent = `AI Model Download လုပ်နေသည်… ${pct}%`;
          bar.style.width = `${pct}%`;
        } else if (p.status === 'done') {
          status.textContent = 'AI Model အဆင်သင့်ဖြစ်ပါပြီ။ အသံကို ပြင်ဆင်နေပါတယ်…';
        }
      }
    });
    status.textContent = 'အသံဖိုင်ကို Browser ထဲမှာ ဖတ်နေပါတယ်…';
    const { audio, duration } = await decodeAudio(file);
    // Process in 20-second chunks to reduce peak inference memory.
    // Timestamps are reconstructed from each chunk's offset.
    const chunkSeconds = 20;
    const allChunks = [];
    const totalParts = Math.ceil(duration / chunkSeconds);
    for (let part = 0; part < totalParts; part++) {
      const startSample = Math.floor(part * chunkSeconds * 16000);
      const endSample = Math.min(audio.length, Math.floor((part + 1) * chunkSeconds * 16000));
      const segment = audio.slice(startSample, endSample);
      status.textContent = `အသံစာသားပြောင်းနေပါတယ်… ${part+1}/${totalParts} အပိုင်း`;
      const out = await transcriber(segment, {
        language: 'burmese',
        task: 'transcribe',
        return_timestamps: true,
        chunk_length_s: 20,
        stride_length_s: 3
      });
      const chunks = out.chunks?.length ? out.chunks : [{text: out.text || '', timestamp: [0, (endSample-startSample)/16000]}];
      for (const c of chunks) {
        const ts = c.timestamp || [0, 0];
        allChunks.push({
          text: c.text,
          timestamp: [ts[0] + part*chunkSeconds, (ts[1] ?? ts[0] + 2) + part*chunkSeconds]
        });
      }
      bar.style.width = `${Math.round((part+1)/totalParts*100)}%`;
    }
    const srt = toSrt(allChunks);
    if (!srt.trim()) throw new Error('စာသားမရရှိပါ။ အသံရှင်းလင်းမှုကို စစ်ပြီး ပြန်စမ်းပါ။');
    srtBox.value = srt;
    outputName = file.name.replace(/\.[^.]+$/, '') + '.srt';
    resultBox.hidden = false;
    status.textContent = 'ပြီးပါပြီ။ SRT ဖိုင်ကို Download လုပ်နိုင်ပါပြီ။';
  } catch (err) {
    console.error(err);
    status.textContent = `အမှား: ${err.message || err}\nဖုန်း/Browser မှတ်ဉာဏ် မလုံလောက်ပါက Mac/ကွန်ပျူတာ Chrome မှာ စမ်းပါ။`;
  } finally {
    runButton.disabled = false;
  }
});

$('download').addEventListener('click', () => {
  const blob = new Blob(['\uFEFF', srtBox.value], { type: 'application/x-subrip;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = outputName; a.click();
  URL.revokeObjectURL(url);
});
$('copy').addEventListener('click', async () => {
  await navigator.clipboard.writeText(srtBox.value);
  status.textContent = 'SRT စာသား Copy လုပ်ပြီးပါပြီ။';
});
