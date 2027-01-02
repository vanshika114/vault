import { useState, useRef } from 'react';
import styles from './AddItemForm.module.css';
import { SUPPORTED_NAMES, SUPPORTED_TYPES } from '../services/imageFormat';
import { ImageError, MAX_IMAGE_BYTES, formatSize, prepareImage } from '../services/imageService';

export const AddItemForm = ({ onAdd, loading }) => {
  const [mode, setMode] = useState(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [uploadStatus, setUploadStatus] = useState('');
  const [imageError, setImageError] = useState('');
  const [savedMessage, setSavedMessage] = useState('');
  const uploading = uploadStatus !== '';
  const fileInputRef = useRef(null);

  const resetForm = () => {
    setMode(null);
    setTitle('');
    setContent('');
    setDescription('');
    setTags('');
    setImageError('');
  };

  const openMode = (nextMode) => {
    setSavedMessage('');
    setMode(nextMode);
  };

  const handleAddText = async () => {
    if (!title.trim() || !content.trim()) {
      alert('Please fill in title and content');
      return;
    }

    const tagArray = tags
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t);

    try {
      await onAdd('text', title, content, description, tagArray);
      resetForm();
    } catch (err) {
      alert('Failed to add text: ' + err.message);
    }
  };

  const handleAddLink = async () => {
    if (!title.trim() || !content.trim()) {
      alert('Please fill in title and URL');
      return;
    }

    const tagArray = tags
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t);

    try {
      const urlObj = new URL(content);
      const metadata = {
        url: content,
        domain: urlObj.hostname,
      };

      await onAdd('link', title, content, description, tagArray, metadata);
      resetForm();
    } catch {
      alert('Please enter a valid URL');
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImageError('');
    setUploadStatus('Checking image…');

    try {
      const image = await prepareImage(file, {
        onCompress: () => setUploadStatus('Compressing image…'),
      });
      setUploadStatus('Saving image…');
      const tagArray = tags
        .split(',')
        .map((t) => t.trim())
        .filter((t) => t);
      const imageTitle = title.trim() || file.name.split('.')[0];

      await onAdd('image', imageTitle, image.dataUrl, description, tagArray, {
        mimeType: image.mimeType,
      });
      resetForm();
      setSavedMessage(
        image.size < image.originalSize
          ? `Image saved. Compressed from ${formatSize(image.originalSize)} to ${formatSize(image.size)}.`
          : 'Image saved.'
      );
    } catch (err) {
      setImageError(
        err instanceof ImageError ? err.message : `The image could not be saved: ${err.message}`
      );
    } finally {
      setUploadStatus('');
      // Lets the user choose the same file again.
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className={styles.container}>
      {!mode && (
        <div className={styles.modeSelector}>
          <h2>Add to Vault</h2>
          <p className={styles.subtitle}>Save anything. Find everything.</p>
          <div className={styles.actions}>
            <button
              className={`${styles.modeButton} ${styles.primary}`}
              onClick={() => openMode('text')}
              disabled={loading}
            >
              Write
            </button>
            <button
              className={`${styles.modeButton} ${styles.secondary}`}
              onClick={() => openMode('link')}
              disabled={loading}
            >
              Paste Link
            </button>
            <button
              className={`${styles.modeButton} ${styles.tertiary}`}
              onClick={() => openMode('image')}
              disabled={loading}
            >
              Upload Image
            </button>
          </div>
          {savedMessage && (
            <p className={styles.status} role="status">
              {savedMessage}
            </p>
          )}
        </div>
      )}

      {mode === 'text' && (
        <div className={styles.form}>
          <h3>Add Text</h3>
          <input
            type="text"
            placeholder="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <textarea
            placeholder="Your text here..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
          <input
            type="text"
            placeholder="Description (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <input
            type="text"
            placeholder="Tags (comma-separated)"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
          />
          <div className={styles.formActions}>
            <button className={styles.primaryButton} onClick={handleAddText} disabled={loading}>
              Save
            </button>
            <button className={styles.secondaryButton} onClick={resetForm} disabled={loading}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {mode === 'link' && (
        <div className={styles.form}>
          <h3>Add Link</h3>
          <input
            type="text"
            placeholder="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            type="text"
            placeholder="https://example.com"
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
          <input
            type="text"
            placeholder="Description (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <input
            type="text"
            placeholder="Tags (comma-separated)"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
          />
          <div className={styles.formActions}>
            <button className={styles.primaryButton} onClick={handleAddLink} disabled={loading}>
              Save
            </button>
            <button className={styles.secondaryButton} onClick={resetForm} disabled={loading}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {mode === 'image' && (
        <div className={styles.form}>
          <h3>Upload Image</h3>
          <input
            type="file"
            accept={SUPPORTED_TYPES.join(',')}
            aria-label="Image file"
            aria-describedby="image-hint"
            onChange={handleImageUpload}
            disabled={uploading}
            ref={fileInputRef}
          />
          <p id="image-hint" className={styles.hint}>
            {SUPPORTED_NAMES}, up to {formatSize(MAX_IMAGE_BYTES)}. Large images are compressed.
          </p>
          {uploadStatus && (
            <p className={styles.status} role="status">
              {uploadStatus}
            </p>
          )}
          {imageError && (
            <p className={styles.error} role="alert">
              {imageError}
            </p>
          )}
          <input
            type="text"
            placeholder="Title (optional)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            type="text"
            placeholder="Description (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <input
            type="text"
            placeholder="Tags (comma-separated)"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
          />
          <div className={styles.formActions}>
            <button className={styles.secondaryButton} onClick={resetForm} disabled={uploading}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
