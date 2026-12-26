'use client';
import Link from 'next/link';
import {
  useEffect,
  useId,
  useRef,
  useState,
  useMemo,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ScanFace,
  ShieldCheck,
  ArrowUpFromLine,
  Check,
  Crop,
  RotateCcw,
  RotateCw,
  FileText,
  ImagePlus,
  Download,
  SlidersHorizontal,
  Palette,
  Move,
  Info,
  ExternalLink,
  CircleHelp,
  X,
  LoaderCircle,
  Image as ImageIcon,
  Ruler,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxEmpty,
} from '@/components/ui/combobox';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  presets,
  countries,
  ratio,
  headRatio,
  outputSize,
  REVIEWED,
  type Preset,
  customPreset,
  defaultCustom,
} from '@/lib/presets';
import {
  autoFrame,
  guideCenterY,
  baseScale,
  cropInside,
  drawPhoto,
  initialTransform,
  inversePoint,
  projectPoint,
  rotate,
  sheetLayout,
  type Face,
  type Transform,
} from '@/lib/geometry';

type LoadedPhoto = {
  canvas: HTMLCanvasElement;
  name: string;
  width: number;
  height: number;
};
const colors = [
  { name: 'White', value: '#ffffff' },
  { name: 'Light grey', value: '#e6e6e6' },
  { name: 'Cream', value: '#f5f0e5' },
  { name: 'Light blue', value: '#d6e7f2' },
];
function Range({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  suffix = '',
  disabled = false,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (n: number) => void;
  suffix?: string;
  disabled?: boolean;
}) {
  const labelId = useId();
  return (
    <div className="range-control">
      <div className="range-label">
        <span id={labelId}>{label}</span>
        <output>
          {Number(value.toFixed(step === 0.01 ? 2 : 1))}
          {suffix}
        </output>
      </div>
      <Slider
        aria-labelledby={labelId}
        value={[value]}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onValueChange={(v) => onChange(Array.isArray(v) ? v[0] : v)}
      />
    </div>
  );
}
function fileLimit(preset: Preset) {
  if (!preset.maxKB) return null;
  const limit =
    preset.maxKB >= 1000 ? `${preset.maxKB / 1000} MB` : `${preset.maxKB} KB`;
  return preset.minKB ? `${preset.minKB} KB–${limit}` : `Up to ${limit}`;
}

export default function Home() {
  const [presetId, setPresetId] = useState('us-passport');
  const [custom, setCustom] = useState(defaultCustom);
  const customSize = useMemo(() => customPreset(custom), [custom]);
  const customError =
    presetId === 'custom' && typeof customSize === 'string' ? customSize : '';
  const preset =
    presetId === 'custom' && typeof customSize !== 'string'
      ? customSize
      : presets.find((p) => p.id === presetId)!;
  const [photo, setPhoto] = useState<LoadedPhoto | null>(null);
  const [transform, setTransform] = useState<Transform>(initialTransform);
  const [face, setFace] = useState<Face | null>(null);
  const [faceState, setFaceState] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [dragging, setDragging] = useState(false);
  const [guides, setGuides] = useState(true);
  const [cutout, setCutout] = useState<HTMLCanvasElement | null>(null);
  const [bg, setBg] = useState('original');
  const [tab, setTab] = useState('crop');
  const [help, setHelp] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [format, setFormat] = useState<'jpeg' | 'png'>('jpeg');
  const [exportError, setExportError] = useState('');
  const [exportMode, setExportMode] = useState('single');
  const [markMode, setMarkMode] = useState<'crown' | 'chin' | null>(null);
  const [markedCrown, setMarkedCrown] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [manualMarks, setManualMarks] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null),
    preview = useRef<HTMLCanvasElement>(null);
  const job = useRef(0),
    busyRef = useRef(false),
    latestPreset = useRef(preset);
  useEffect(() => {
    latestPreset.current = preset;
  }, [preset]);
  const pan = useRef<{ x: number; y: number; t: Transform } | null>(null);
  const aspect = ratio(preset),
    [outW, outH] = outputSize(preset);
  const layout = sheetLayout(preset.width, preset.height);
  const selectedDocs = presets.filter((p) => p.country === preset.country);
  const disabled = !photo || !!busy || !!customError;
  const dimensions = preset.digitalOnly
    ? `${outW} × ${outH} px`
    : `${preset.width} × ${preset.height} mm`;
  const sheetAvailable = !preset.digitalOnly && layout.count > 0;
  const headRange = preset.head
    ?.map((n) =>
      preset.digitalOnly ? Math.round((n / preset.height) * 100) : n,
    )
    .join('–');
  const measuredUnit = preset.digitalOnly ? '%' : ' mm';
  const projected =
    photo && face
      ? {
          crown: projectPoint(
            face.crown,
            transform,
            photo.width,
            photo.height,
            aspect,
          ),
          chin: projectPoint(
            face.chin,
            transform,
            photo.width,
            photo.height,
            aspect,
          ),
        }
      : null;
  const measured = projected
    ? (projected.chin.y - projected.crown.y) * preset.height
    : null;
  const headOK =
    measured !== null && preset.head
      ? measured >= preset.head[0] - 1e-7 && measured <= preset.head[1] + 1e-7
      : null;
  const headClipped =
    projected &&
    (projected.crown.x < 0 ||
      projected.crown.x > 1 ||
      projected.chin.x < 0 ||
      projected.chin.x > 1 ||
      projected.crown.y < 0 ||
      projected.chin.y > 1 ||
      projected.crown.y >= projected.chin.y);
  const inside = photo
    ? cropInside(transform, photo.width, photo.height, aspect)
    : true;
  const sampling = photo
    ? Math.max(outW / photo.width, outH / photo.height) * transform.zoom
    : 1;
  const update = (v: Partial<Transform>) =>
    setTransform((t) => ({ ...t, ...v }));

  useEffect(() => {
    if (photo && preview.current)
      drawPhoto(
        preview.current,
        bg === 'original' ? photo.canvas : (cutout ?? photo.canvas),
        photo.width,
        photo.height,
        transform,
        bg === 'original' ? '#ffffff' : bg,
      );
  }, [photo, transform, cutout, bg, outW, outH, customError]);
  useEffect(
    () => () => {
      job.current++;
    },
    [],
  );

  function choosePreset(id: string) {
    if (id === presetId) return;
    const next =
      id === 'custom' && typeof customSize !== 'string'
        ? customSize
        : presets.find((p) => p.id === id)!;
    setMarkMode(null);
    if (next.jpegOnly) setFormat('jpeg');
    setPresetId(id);
    setBg('original');
    setExportMode('single');
    setExportOpen(false);
    if (photo && face)
      setTransform(autoFrame(face, photo.width, photo.height, next));
    else setTransform(initialTransform);
    setMessage('');
  }
  async function detect(p: LoadedPhoto, token: number) {
    setBusy('Detecting face…');
    setFaceState('');
    try {
      const { detectFace } = await import('@/lib/vision');
      if (token !== job.current) return;
      const result = await detectFace(p.canvas);
      if (token !== job.current) return;
      if (result.count !== 1 || !result.face) {
        setFaceState(
          result.count > 1
            ? 'Multiple faces found. Choose a photo of one person.'
            : 'No face detected. Mark the crown and chin manually.',
        );
        return;
      }
      setFace(result.face);
      setTransform(
        autoFrame(result.face, p.width, p.height, latestPreset.current),
      );
      setFaceState('Check the estimated crown and chin positions.');
      setManualMarks(false);
    } catch {
      if (token === job.current)
        setFaceState(
          'Face detection unavailable. Mark the crown and chin manually.',
        );
    } finally {
      if (token === job.current) {
        setBusy('');
        busyRef.current = false;
      }
    }
  }
  async function loadFile(file?: File) {
    if (!file || busyRef.current) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setMessage(
        'Choose a JPG, PNG or WebP image. For HEIC, export the photo as JPG first.',
      );
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setMessage('Choose a photo of 25 MB or less.');
      return;
    }
    const token = ++job.current;
    busyRef.current = true;
    setBusy('Opening photo…');
    setMessage('');
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
      });
      if (bitmap.width * bitmap.height > 80000000) {
        bitmap.close();
        throw new Error('Choose a photo of 80 megapixels or less.');
      }
      const scale = Math.min(1, 4096 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas
        .getContext('2d')!
        .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const p = {
        canvas,
        name: file.name,
        width: canvas.width,
        height: canvas.height,
      };
      setPhoto(p);
      setGuides(true);
      setTab('crop');
      setFace(null);
      setCutout(null);
      setBg('original');
      setTransform(initialTransform);
      setMarkMode(null);
      setManualMarks(false);
      await detect(p, token);
    } catch (e) {
      if (token === job.current) {
        setMessage(
          e instanceof Error
            ? e.message
            : 'Could not open this image. Try a JPG or PNG.',
        );
        setBusy('');
        busyRef.current = false;
      }
    }
  }
  async function changeBackground(value: string) {
    if (!photo || busyRef.current) return;
    if (value === 'original' || cutout) {
      setBg(value);
      return;
    }
    const token = job.current;
    busyRef.current = true;
    setBusy('Separating the background…');
    setMessage('');
    try {
      const { removeBackground } = await import('@/lib/vision');
      if (token !== job.current) return;
      const result = await removeBackground(photo.canvas);
      if (token === job.current) {
        setCutout(result);
        setBg(value);
      }
    } catch {
      if (token === job.current)
        setMessage(
          'Background removal failed. Try the latest Chrome, Edge or Safari.',
        );
    } finally {
      if (token === job.current) {
        setBusy('');
        busyRef.current = false;
      }
    }
  }
  function beginPan(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (disabled || !photo) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (markMode) {
      const point = inversePoint(
        {
          x: (e.clientX - rect.left) / rect.width,
          y: (e.clientY - rect.top) / rect.height,
        },
        transform,
        photo.width,
        photo.height,
        aspect,
      );
      if (markMode === 'crown') {
        setMarkedCrown(point);
        setMarkMode('chin');
      } else if (markedCrown) {
        const top = projectPoint(
            markedCrown,
            transform,
            photo.width,
            photo.height,
            aspect,
          ),
          bottom = projectPoint(
            point,
            transform,
            photo.width,
            photo.height,
            aspect,
          );
        if (bottom.y - top.y < 0.05) {
          setMessage('Mark the chin below the crown.');
          return;
        }
        const eyeMid = {
          x: (markedCrown.x + point.x) / 2,
          y: markedCrown.y + (point.y - markedCrown.y) * 0.45,
        };
        const eyeOffset = rotate({ x: 30, y: 0 }, -transform.angle);
        setFace({
          crown: markedCrown,
          chin: point,
          leftEye: { x: eyeMid.x - eyeOffset.x, y: eyeMid.y - eyeOffset.y },
          rightEye: { x: eyeMid.x + eyeOffset.x, y: eyeMid.y + eyeOffset.y },
        });
        setManualMarks(true);
        setMarkMode(null);
        setFaceState('Head height measured from your marks.');
        setGuides(true);
        setMessage(
          'Crown and chin updated. Use Auto-frame to fit the selected size.',
        );
      }
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    pan.current = { x: e.clientX, y: e.clientY, t: transform };
  }
  function movePan(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!pan.current || !photo) return;
    const rect = e.currentTarget.getBoundingClientRect(),
      scale =
        baseScale(photo.width, photo.height, aspect) *
        pan.current.t.zoom *
        rect.height;
    const d = rotate(
      {
        x: (e.clientX - pan.current.x) / scale,
        y: (e.clientY - pan.current.y) / scale,
      },
      -pan.current.t.angle,
    );
    setTransform({
      ...pan.current.t,
      x: pan.current.t.x - d.x / photo.width,
      y: pan.current.t.y - d.y / photo.height,
    });
  }
  async function cancelWork() {
    job.current++;
    setBusy('');
    busyRef.current = false;
    if (face) setMessage('Processing cancelled.');
    else setFaceState('Processing cancelled. Use the manual controls.');
    const { cancelProcessing } = await import('@/lib/vision');
    cancelProcessing();
  }
  function reset() {
    setTransform(initialTransform);
    setBg('original');
    setMarkMode(null);
    setMessage('Edits reset.');
  }
  async function download() {
    if (
      !photo ||
      disabled ||
      !inside ||
      (exportMode === 'sheet' && !sheetAvailable)
    )
      return;
    setExportError('');
    busyRef.current = true;
    setBusy('Preparing download…');
    setMessage('');
    try {
      const { exportPhoto } = await import('@/lib/export');
      await exportPhoto({
        photo,
        source: bg === 'original' ? photo.canvas : (cutout ?? photo.canvas),
        transform,
        preset,
        background: bg === 'original' ? '#ffffff' : bg,
        format,
        sheet: exportMode === 'sheet',
      });
      setExportOpen(false);
      setMessage('Download started.');
    } catch (e) {
      setExportError(
        e instanceof Error ? e.message : 'Download failed. Try again.',
      );
    } finally {
      setBusy('');
      busyRef.current = false;
    }
  }
  const guideHeight = headRatio(preset);
  const guideCenter = guideCenterY(guideHeight);
  const gTop = projected?.crown.y ?? guideCenter - guideHeight / 2,
    gBottom = projected?.chin.y ?? guideCenter + guideHeight / 2;

  return (
    <div className="studio-app">
      <header className="site-header">
        <Link className="brand" href="/" aria-label="Framewell home">
          <span className="brand-icon">
            <ScanFace size={23} />
          </span>
          framewell<span className="brand-dot">.</span>
        </Link>
        <h1>Passport photo editor</h1>
        <button
          className="help-button"
          aria-label="Photo tips and privacy"
          onClick={() => setHelp(true)}
        >
          <CircleHelp size={18} /> Photo tips &amp; privacy
        </button>
      </header>
      <main>
        <div className="editor-grid">
          <aside className="document-panel">
            <div className="panel-title">
              <span className="small-icon">
                <FileText size={18} />
              </span>
              <h2>Document details</h2>
            </div>
            <div className="document-fields">
              <div>
                <label className="field-label" htmlFor="country">
                  Country / region
                </label>
                <Combobox
                  items={countries}
                  disabled={!!busy}
                  value={preset.country}
                  onValueChange={(v) => {
                    if (v)
                      choosePreset(presets.find((p) => p.country === v)!.id);
                  }}
                >
                  <ComboboxInput
                    id="country"
                    className="country-input"
                    placeholder="Search countries"
                    disabled={!!busy}
                  />
                  <ComboboxContent>
                    <ComboboxEmpty>
                      No matching country. Choose Custom size.
                    </ComboboxEmpty>
                    <ComboboxList>
                      {(country: string) => (
                        <ComboboxItem key={country} value={country}>
                          {presets.find((p) => p.country === country)?.flag}{' '}
                          {country}
                        </ComboboxItem>
                      )}
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
              </div>
              <div>
                <label
                  className="field-label"
                  id="document-label"
                  htmlFor="document-type"
                >
                  Document type
                </label>
                <Select
                  value={preset.id}
                  onValueChange={(v) => {
                    if (v) choosePreset(v);
                  }}
                  disabled={!!busy}
                >
                  <SelectTrigger
                    id="document-type"
                    aria-labelledby="document-label"
                    className="document-select"
                  >
                    <SelectValue>{preset.document}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {selectedDocs.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.document}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {preset.id === 'custom' && (
              <div className="custom-fields">
                {(
                  [
                    { key: 'width', label: 'Width (mm)' },
                    { key: 'height', label: 'Height (mm)' },
                    { key: 'min', label: 'Head min (mm)' },
                    { key: 'max', label: 'Head max (mm)' },
                  ] as const
                ).map((f) => (
                  <label key={f.key}>
                    {f.label}
                    <input
                      type="number"
                      min={1}
                      max={100}
                      step="any"
                      disabled={!!busy}
                      value={custom[f.key]}
                      aria-describedby={customError ? 'size-error' : undefined}
                      onChange={(e) => {
                        const fields = { ...custom, [f.key]: e.target.value };
                        setCustom(fields);
                        setMarkMode(null);
                        setExportMode('single');
                        const next = customPreset(fields);
                        if (photo && face && typeof next !== 'string')
                          setTransform(
                            autoFrame(face, photo.width, photo.height, next),
                          );
                      }}
                    />
                  </label>
                ))}
              </div>
            )}
            {customError ? (
              <p role="alert" className="warning-text" id="size-error">
                {customError}
              </p>
            ) : (
              <>
                <div className="spec-card">
                  <div className="spec-heading">
                    <span>Photo size</span>
                    <span aria-hidden="true">{preset.flag}</span>
                  </div>
                  <div className="dimension-display">{dimensions}</div>
                  <dl>
                    {!preset.digitalOnly && (
                      <div>
                        <dt>At 300 dpi</dt>
                        <dd>
                          {outW} × {outH} px
                        </dd>
                      </div>
                    )}
                    {headRange && (
                      <div>
                        <dt>Head height</dt>
                        <dd>
                          {headRange}
                          {measuredUnit}
                        </dd>
                      </div>
                    )}
                    <div>
                      <dt>Background</dt>
                      <dd>{preset.background}</dd>
                    </div>
                    {preset.maxKB && (
                      <div>
                        <dt>{preset.jpegOnly ? 'JPG' : 'JPG or PNG'}</dt>
                        <dd>{fileLimit(preset)}</dd>
                      </div>
                    )}
                  </dl>
                </div>
                <p className="document-note">{preset.note}</p>
                {preset.source && (
                  <a
                    className="source-link"
                    href={preset.source}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Official requirements <ExternalLink size={14} />
                  </a>
                )}
              </>
            )}
          </aside>
          <section className="canvas-panel" aria-label="Photo workspace">
            {photo && (
              <div className="canvas-toolbar">
                <span className="filename" title={photo.name}>
                  {photo.name}
                </span>
                <button
                  disabled={!!busy}
                  onClick={() => fileInput.current?.click()}
                  className="text-button"
                >
                  <ImagePlus size={16} /> Replace photo
                </button>
              </div>
            )}
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              aria-label="Choose your photo"
              onChange={(e) => {
                void loadFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <div
              className={`canvas-stage ${dragging ? 'dragging' : ''} ${photo ? 'has-photo' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void loadFile(e.dataTransfer.files[0]);
              }}
            >
              {!photo ? (
                <div className="upload-area">
                  <div className="upload-corners">
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="photo-stack" aria-hidden="true">
                    <div className="portrait">
                      <span />
                    </div>
                  </div>
                  <h2>Drop a photo here</h2>
                  <small>JPG, PNG or WebP · Up to 25 MB</small>
                  <button
                    className="primary-button upload-button"
                    disabled={!!busy}
                    onClick={() => fileInput.current?.click()}
                  >
                    <ArrowUpFromLine size={18} />
                    Choose a photo
                  </button>
                </div>
              ) : (
                <div className="photo-surround" hidden={!!customError}>
                  <div className="photo-dimension top">{dimensions}</div>
                  <div
                    className={`photo-frame ${markMode ? 'marking' : ''}`}
                    style={{
                      aspectRatio: aspect,
                      width: `min(100%, ${Math.min(430, 410 * aspect)}px)`,
                    }}
                  >
                    <canvas
                      ref={preview}
                      width={outW}
                      height={outH}
                      aria-label={
                        markMode
                          ? `Select the ${markMode}`
                          : 'Photo preview. Drag to move or use arrow keys for fine adjustment.'
                      }
                      tabIndex={0}
                      onPointerDown={beginPan}
                      onPointerMove={movePan}
                      onPointerUp={() => {
                        pan.current = null;
                      }}
                      onPointerCancel={() => {
                        pan.current = null;
                      }}
                      onKeyDown={(e) => {
                        if (disabled) return;
                        const key = e.key;
                        if (
                          ![
                            'ArrowLeft',
                            'ArrowRight',
                            'ArrowUp',
                            'ArrowDown',
                          ].includes(key)
                        )
                          return;
                        e.preventDefault();
                        const step = e.shiftKey ? 10 : 1;
                        const dx =
                          key === 'ArrowLeft'
                            ? step
                            : key === 'ArrowRight'
                              ? -step
                              : 0;
                        const dy =
                          key === 'ArrowUp'
                            ? step
                            : key === 'ArrowDown'
                              ? -step
                              : 0;
                        setTransform((t) => {
                          const point = inversePoint(
                            { x: 0.5 + dx / outW, y: 0.5 + dy / outH },
                            t,
                            photo.width,
                            photo.height,
                            aspect,
                          );
                          return {
                            ...t,
                            x: point.x / photo.width,
                            y: point.y / photo.height,
                          };
                        });
                      }}
                    />
                    {guides && !markMode && (
                      <div className="guides" aria-hidden="true">
                        <div className="center-guide" />
                        <div
                          className="head-oval"
                          style={{
                            top: `${gTop * 100}%`,
                            height: `${(gBottom - gTop) * 100}%`,
                          }}
                        />
                        <div
                          className="head-line"
                          style={{ top: `${gTop * 100}%` }}
                        >
                          <span>Crown</span>
                        </div>
                        <div
                          className="head-line"
                          style={{ top: `${gBottom * 100}%` }}
                        >
                          <span>Chin</span>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="photo-dimension bottom">
                    {markMode ? (
                      `Select the ${markMode}`
                    ) : (
                      <>
                        {' '}
                        <Move size={13} /> Drag or use arrow keys to reposition
                      </>
                    )}
                  </div>
                </div>
              )}
              {photo && customError && (
                <p>Correct the dimensions to preview the crop.</p>
              )}
              {busy && !exportOpen && (
                <output className="processing-overlay">
                  <LoaderCircle className="spinning" size={27} />
                  <strong>{busy}</strong>

                  {photo && (
                    <button
                      className="cancel-processing"
                      onClick={() => void cancelWork()}
                    >
                      Continue manually
                    </button>
                  )}
                </output>
              )}
            </div>
            {photo && !customError && !busy && (
              <div className="photo-feedback" aria-live="polite">
                <span>
                  <ScanFace size={16} />
                  {faceState}
                </span>
                <span>
                  {photo.width} × {photo.height} px
                </span>
                {!inside && (
                  <p className="warning-text">
                    Zoom in or move the photo to remove blank edges.
                  </p>
                )}
                {sampling > 1.05 && (
                  <p className="warning-text">
                    This crop requires upscaling. Use a higher-resolution photo.
                  </p>
                )}
              </div>
            )}
          </section>
          <aside className="adjust-panel">
            <div className="panel-title">
              <span className="small-icon">
                <SlidersHorizontal size={17} />
              </span>
              <h2>Adjustments</h2>
            </div>
            <Tabs value={tab} onValueChange={(v) => setTab(v as string)}>
              <TabsList className="edit-tabs" aria-label="Adjustments">
                <TabsTrigger value="crop">
                  <Crop size={15} />
                  Frame
                </TabsTrigger>
                <TabsTrigger value="background">
                  <Palette size={15} />
                  Background
                </TabsTrigger>
              </TabsList>
              <TabsContent value="crop" className="crop-controls">
                <button
                  className="auto-button"
                  disabled={disabled}
                  onClick={() => {
                    setMarkMode(null);
                    if (photo && face) {
                      setTransform(
                        autoFrame(face, photo.width, photo.height, preset),
                      );
                      setGuides(true);
                      setMessage(
                        'Photo framed. Check the crown and chin guides.',
                      );
                    } else if (photo) {
                      busyRef.current = true;
                      void detect(photo, job.current);
                    }
                  }}
                >
                  <ScanFace size={17} />
                  Auto-frame photo
                </button>
                <fieldset disabled={disabled} className="adjust-controls">
                  <Range
                    label="Zoom"
                    min={Math.min(0.1, transform.zoom)}
                    max={Math.max(5, transform.zoom)}
                    step={0.01}
                    value={transform.zoom}
                    onChange={(v) => update({ zoom: v })}
                    suffix="×"
                    disabled={disabled}
                  />
                  <Range
                    label="Straighten"
                    min={-180}
                    max={180}
                    step={0.1}
                    value={transform.angle}
                    onChange={(v) => update({ angle: v })}
                    suffix="°"
                    disabled={disabled}
                  />
                  <div className="rotate-buttons">
                    <button
                      onClick={() =>
                        update({
                          angle: ((transform.angle - 90 + 540) % 360) - 180,
                        })
                      }
                    >
                      <RotateCcw size={16} />
                      Rotate left
                    </button>
                    <button
                      onClick={() =>
                        update({
                          angle: ((transform.angle + 90 + 540) % 360) - 180,
                        })
                      }
                    >
                      <RotateCw size={16} />
                      Rotate right
                    </button>
                  </div>
                </fieldset>
                <div className="toggle-row">
                  <label htmlFor="show-guides">Show face guides</label>
                  <Switch
                    id="show-guides"
                    checked={guides}
                    disabled={disabled || !!markMode}
                    onCheckedChange={setGuides}
                  />
                </div>
                <button
                  className="mark-button"
                  disabled={disabled}
                  onClick={() => {
                    if (!markMode) preview.current?.focus();
                    setMarkMode(markMode ? null : 'crown');
                    setMessage('');
                  }}
                >
                  <Ruler size={15} />
                  {markMode ? 'Cancel marking' : 'Mark crown & chin manually'}
                </button>
                {measured !== null && !customError && (
                  <div className="head-readout" aria-live="polite">
                    <div>
                      <span>
                        {manualMarks ? 'Head height' : 'Est. head height'}
                      </span>
                      <strong>
                        {measured > 0
                          ? (preset.digitalOnly
                              ? (measured / preset.height) * 100
                              : measured
                            ).toFixed(1) + measuredUnit
                          : '—'}
                      </strong>
                    </div>
                    {headClipped ? (
                      <p className="warning-text">
                        Keep the whole head upright and in frame.
                      </p>
                    ) : headOK === true ? (
                      <p>
                        <Check size={14} /> Within range
                      </p>
                    ) : headOK === false ? (
                      <p className="warning-text">
                        Adjust zoom to {headRange}
                        {measuredUnit}.
                      </p>
                    ) : null}
                  </div>
                )}
              </TabsContent>
              <TabsContent value="background">
                <button
                  className={`original-bg ${bg === 'original' ? 'selected' : ''}`}
                  aria-pressed={bg === 'original'}
                  disabled={disabled}
                  onClick={() => void changeBackground('original')}
                >
                  <ImageIcon size={17} />
                  Keep original{bg === 'original' && <Check size={15} />}
                </button>
                <div className="color-options">
                  {colors.map((c) => (
                    <button
                      className={bg === c.value ? 'selected' : ''}
                      key={c.value}
                      aria-pressed={bg === c.value}
                      disabled={disabled}
                      onClick={() => void changeBackground(c.value)}
                    >
                      <span style={{ background: c.value }}>
                        {bg === c.value && <Check size={15} />}
                      </span>
                      {c.name}
                    </button>
                  ))}
                </div>
                <label className="custom-color">
                  Custom colour
                  <input
                    type="color"
                    aria-label="Custom background colour"
                    value={bg === 'original' ? '#ffffff' : bg}
                    disabled={disabled}
                    onChange={(e) => void changeBackground(e.target.value)}
                  />
                </label>
                <div className="background-advice">
                  <Info size={16} />
                  <p>
                    {preset.noEdits
                      ? 'This document requires an unaltered photo. Keep the original background.'
                      : 'Check whether edits are allowed. Inspect hair and clothing edges after removal.'}
                  </p>
                </div>
              </TabsContent>
            </Tabs>
            <div className="adjust-bottom">
              <button
                className="reset-button"
                disabled={disabled}
                onClick={reset}
              >
                <RefreshCw size={14} />
                Reset edits
              </button>
              <button
                className="primary-button download-button"
                disabled={disabled}
                onClick={() => {
                  setExportError('');
                  setMessage('');
                  setExportOpen(true);
                }}
              >
                <Download size={17} />
                Download photo
              </button>
            </div>
          </aside>
        </div>
        {message && (
          <output className="message-bar">
            <Info size={16} />
            <span>{message}</span>
            <button aria-label="Dismiss message" onClick={() => setMessage('')}>
              <X size={16} />
            </button>
          </output>
        )}
      </main>
      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent className="help-dialog">
          <DialogTitle>Photo tips &amp; privacy</DialogTitle>
          <ul className="tips-list">
            <li>
              <strong>Position</strong>
              <p>
                Face the camera at eye level. Keep your head upright, eyes open
                and expression neutral.
              </p>
            </li>
            <li>
              <strong>Lighting</strong>
              <p>
                Use even light and a plain background. Avoid shadows and glare.
              </p>
            </li>
            <li>
              <strong>Framing</strong>
              <p>
                Include your head and shoulders. Check the crown and chin guides
                after automatic framing. The crown position is estimated.
              </p>
            </li>
            <li>
              <strong>Document requirements</strong>
              <p>
                Some authorities require professional photos or prohibit edits.
                Check the official rules before submitting. Framing checks
                cannot guarantee acceptance.
              </p>
            </li>
          </ul>
          <div className="privacy-explanation">
            <ShieldCheck size={20} />
            <div>
              <strong>Photo privacy</strong>
              <p>
                This site downloads the processing models to your browser.
                Photos, facial landmarks and background masks are processed
                locally and are never sent to a server. Closing the tab clears
                your session.
              </p>
            </div>
          </div>
          <p className="review-date">Preset sources reviewed {REVIEWED}.</p>
        </DialogContent>
      </Dialog>
      <Dialog
        open={exportOpen}
        onOpenChange={(v) => {
          if (!busy) setExportOpen(v);
        }}
      >
        <DialogContent className="export-dialog">
          <DialogTitle>Download photo</DialogTitle>
          <DialogDescription>
            {preset.id === 'custom'
              ? preset.country
              : `${preset.country} · ${preset.document}`}
          </DialogDescription>
          {sheetAvailable && (
            <Tabs
              value={exportMode}
              onValueChange={(v) => {
                setExportMode(v as string);
                setExportError('');
              }}
            >
              <TabsList className="export-tabs" aria-label="Download layout">
                <TabsTrigger value="single" disabled={!!busy}>
                  <ImageIcon size={16} />
                  Single photo
                </TabsTrigger>
                <TabsTrigger value="sheet" disabled={!!busy}>
                  <Printer size={16} />4 × 6″ sheet
                </TabsTrigger>
              </TabsList>
            </Tabs>
          )}
          <div className="export-summary">
            <strong>
              {exportMode === 'sheet'
                ? layout.count === 1
                  ? `1 photo · ${dimensions}`
                  : `${layout.count} photos · ${dimensions} each`
                : dimensions}
            </strong>
            {preset.digitalOnly ? (
              <p>
                {preset.jpegOnly ? 'JPG' : 'JPG or PNG'} · {fileLimit(preset)}
              </p>
            ) : (
              <p>
                {exportMode === 'sheet' ? '1800 × 1200' : `${outW} × ${outH}`}{' '}
                px · 300 dpi
              </p>
            )}
          </div>
          {!preset.digitalOnly && (
            <p className="print-instructions">
              {exportMode === 'sheet' &&
                'Use 4 × 6 inch paper in landscape orientation. '}
              Print at actual size (100%). Turn off fit to page and borderless
              enlargement.
            </p>
          )}
          {!preset.jpegOnly && (
            <div>
              <label
                className="field-label"
                id="format-label"
                htmlFor="export-format"
              >
                File format
              </label>
              <Select
                value={format}
                disabled={!!busy}
                onValueChange={(v) => {
                  if (v === 'jpeg' || v === 'png') setFormat(v);
                  setExportError('');
                }}
              >
                <SelectTrigger
                  id="export-format"
                  className="document-select"
                  aria-labelledby="format-label"
                >
                  <SelectValue>{format === 'jpeg' ? 'JPG' : 'PNG'}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="jpeg">JPG</SelectItem>
                  <SelectItem value="png">PNG</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="export-checks">
            {!preset.digitalOnly && !sheetAvailable && (
              <p>
                This size does not fit on a 4 × 6 inch sheet with cut marks.
              </p>
            )}
            {bg !== 'original' && preset.noEdits && (
              <p className="warning-text">
                <Info size={15} />
                This document requires the original background.
              </p>
            )}
            {!inside && (
              <p className="warning-text">
                <Info size={15} />
                Your crop includes blank edges. Adjust framing first.
              </p>
            )}
            {(preset.id === 'ca-passport' || preset.id === 'fr-id') && (
              <p className="warning-text">
                <Info size={15} />
                {preset.note}
              </p>
            )}
            {headClipped && (
              <p className="warning-text">
                Keep the whole head upright and in frame.
              </p>
            )}
            {headOK === false && !headClipped && (
              <p className="warning-text">
                Head height falls outside the selected range.
              </p>
            )}
            {exportError && (
              <p role="alert" className="warning-text">
                {exportError}
              </p>
            )}
          </div>
          <button
            className="primary-button"
            disabled={disabled || !inside}
            onClick={() => void download()}
          >
            {busy ? (
              <LoaderCircle className="spinning" size={17} />
            ) : (
              <Download size={17} />
            )}
            {busy ||
              (exportMode === 'sheet' ? 'Save print sheet' : 'Save photo')}
          </button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
