import { useEffect, useRef, useState } from 'react';
import { uploadProductImage } from '../utils/cloudinary';
import { colorSlug, emptyAdminColorVariant } from '../utils/colorVariants';
import { getLiveImageUrl, handleImageError } from '../utils/imageFallback';

const presetColors = [
  ['Black', '#171717'], ['White', '#ffffff'], ['Silver', '#bfc5cd'], ['Gold', '#d4af37'],
  ['Rose Gold', '#b76e79'], ['Grey', '#808080'], ['Brown', '#795548'], ['Beige', '#d6c3a5'],
  ['Red', '#dc2626'], ['Pink', '#ec4899'], ['Purple', '#7c3aed'], ['Blue', '#2563eb'],
  ['Navy', '#172554'], ['Green', '#15803d'], ['Orange', '#ea580c'], ['Yellow', '#eab308'],
];

const inputClass = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm';
const buttonClass = 'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium hover:bg-gray-100 disabled:opacity-50';

function pickerValue(hex) {
  if (/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  if (/^#[0-9a-f]{3}$/i.test(hex)) return '#' + [...hex.slice(1)].map((digit) => digit.repeat(2)).join('');
  return '#000000';
}

function ColorRow({ variant, index, update, remove, upload, busy }) {
  const [imageUrl, setImageUrl] = useState('');
  const [urlError, setUrlError] = useState('');
  const name = variant.color || 'Color ' + (index + 1);
  const images = variant.images || [];

  const setImages = (urls) => update({ images: urls, image: urls[0] || '' });

  const addUrl = () => {
    try {
      const url = new URL(imageUrl.trim());
      if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error();
      const value = url.href;
      if (!images.includes(value)) setImages([...images, value]);
      setImageUrl('');
      setUrlError('');
    } catch {
      setUrlError('Enter an image URL starting with https:// or http://.');
    }
  };

  return (
    <fieldset disabled={busy} className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
      <legend className="px-1 text-sm font-semibold text-gray-800">{name}</legend>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-medium text-gray-700">
          Color name
          <input className={inputClass} value={variant.color} placeholder="e.g. Forest Green"
            onChange={(event) => update({ color: event.target.value })} />
        </label>
        <div className="flex items-end gap-2">
          <label className="flex-1 text-xs font-medium text-gray-700">
            Hex code
            <input className={inputClass} value={variant.hex} placeholder="#15803d"
              onChange={(event) => update({ hex: event.target.value })} />
          </label>
          <input type="color" aria-label="Custom color picker" value={pickerValue(variant.hex)}
            onChange={(event) => update({ hex: event.target.value })}
            className="h-9 w-10 cursor-pointer rounded border border-gray-300 bg-white p-1" />
        </div>
        <label className="text-xs font-medium text-gray-700">
          Stock
          <input type="number" min="0" step="1" className={inputClass} placeholder="Use product stock"
            value={variant.stock} onChange={(event) => update({ stock: event.target.value })} />
        </label>
        <label className="text-xs font-medium text-gray-700">
          Price
          <input type="number" min="0" step="any" className={inputClass} placeholder="Use product price"
            value={variant.price} onChange={(event) => update({ price: event.target.value })} />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {images.map((url, position) => (
          <div className="relative" key={url}>
            <img src={getLiveImageUrl(url)} alt={name + ' photo ' + (position + 1)}
              className="h-14 w-14 rounded-lg border border-gray-300 object-cover"
              onError={(event) => handleImageError(event, 56, 56)} />
            <button type="button" aria-label={'Remove photo ' + (position + 1)}
              onClick={() => setImages(images.filter((_, i) => i !== position))}
              className="absolute -right-2 -top-2 h-6 w-6 rounded-full bg-red-700 text-sm text-white">×</button>
          </div>
        ))}
        <label className={buttonClass + ' cursor-pointer focus-within:ring-2 focus-within:ring-blue-600'}>
          Upload images
          <input type="file" accept="image/*" multiple className="sr-only"
            onChange={(event) => {
              const files = Array.from(event.target.files || []);
              event.target.value = '';
              if (files.length) upload(files);
            }} />
        </label>
        <button type="button" className="ml-auto text-sm font-medium text-red-700" onClick={remove}>Remove color</button>
      </div>

      <div className="flex flex-wrap gap-2">
        <input aria-label="Image URL" className={inputClass + ' flex-1 min-w-40'} placeholder="Paste an image URL"
          value={imageUrl} onChange={(event) => { setImageUrl(event.target.value); setUrlError(''); }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') { event.preventDefault(); addUrl(); }
          }} />
        <button type="button" className={buttonClass} onClick={addUrl} disabled={!imageUrl.trim()}>Add URL</button>
      </div>
      {urlError && <p role="alert" className="text-sm text-red-700">{urlError}</p>}
    </fieldset>
  );
}

export default function ColorVariantsEditor({ variants, onChange, onClear, onUploadingChange, saving }) {
  const mounted = useRef(false);
  const pending = useRef(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (pending.current) onUploadingChange(false);
    };
  }, [onUploadingChange]);

  const updateRow = (id, patch) => onChange((rows) =>
    rows.map((row) => row.editorId === id ? { ...row, ...patch } : row)
  );

  const upload = async (variant, files) => {
    if (pending.current || saving) return;
    pending.current = true;
    onUploadingChange(true);
    setUploadError('');
    const urls = [];
    const failed = [];
    try {
      for (const [index, file] of files.entries()) {
        if (!mounted.current) return;
        setUploadStatus('Uploading ' + (index + 1) + ' of ' + files.length + ' for ' + (variant.color || 'this color') + '…');
        try {
          const result = await uploadProductImage(file);
          urls.push(result.url);
          if (result.warning) failed.push(file.name + ': ' + result.warning);
        } catch (error) {
          failed.push(file.name + ': ' + (error.message || 'Image upload failed.'));
        }
      }
      if (!mounted.current) return;
      if (urls.length) {
        const images = [...new Set([...(variant.images || []), ...urls])];
        updateRow(variant.editorId, { images, image: images[0] });
      }
      if (failed.length) setUploadError(failed.join(' '));
    } finally {
      pending.current = false;
      if (mounted.current) {
        setUploadStatus('');
        onUploadingChange(false);
      }
    }
  };

  const addColor = (color = '', hex = '') =>
    onChange((rows) => [...rows, { ...emptyAdminColorVariant(), color, hex }]);

  const usedColors = new Set(variants.map(({ color }) => colorSlug(color)));
  const busy = saving || Boolean(uploadStatus);

  return (
    <section aria-label="Product colors" className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Add a preset color" className={inputClass + ' max-w-56'} value="" disabled={busy}
          onChange={(event) => {
            const preset = presetColors.find(([color]) => color === event.target.value);
            if (preset) addColor(...preset);
          }}>
          <option value="">Select a color…</option>
          {presetColors.map(([color]) => <option key={color} disabled={usedColors.has(colorSlug(color))}>{color}</option>)}
        </select>
        <button type="button" className={buttonClass} disabled={busy} onClick={() => addColor()}>Add custom color</button>
        {variants.length > 0 && (
          <button type="button" className={buttonClass} disabled={busy} onClick={onClear}>Remove all colors</button>
        )}
      </div>
      <p className="text-sm text-gray-600">
        {variants.length
          ? 'Add photos to each color to give it its own gallery. Removing all colors keeps the photos under Product Images.'
          : 'Colors are optional. Upload photos under Product Images for a regular gallery.'}
      </p>
      {variants.map((variant, index) => (
        <ColorRow key={variant.editorId} variant={variant} index={index} busy={busy}
          update={(patch) => updateRow(variant.editorId, patch)}
          remove={() => onChange((rows) => rows.filter((row) => row.editorId !== variant.editorId))}
          upload={(files) => upload(variant, files)} />
      ))}
      {uploadStatus && <p role="status" className="text-sm text-gray-700">{uploadStatus}</p>}
      {uploadError && <p role="alert" className="text-sm text-red-700">{uploadError}</p>}
    </section>
  );
}
