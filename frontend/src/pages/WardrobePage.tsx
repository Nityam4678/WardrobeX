import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDownWideNarrow,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  CircleAlert,
  Filter,
  Plus,
  Search,
  Shirt,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  clothingCategories,
  clothingSeasons,
  analyzeClothing,
  getClothingItem,
  getWardrobe,
  removeClothingItem,
  saveAnalyzedClothingItem,
  updateClothingItem,
  type ClothingAnalysis,
  type ClothingItem,
  type ClothingItemInput,
  type WardrobeResult,
} from '../services/wardrobe'
import { getApiErrorMessage } from '../utils/apiError'
import './WardrobePage.css'

type DialogMode = 'create' | 'view' | 'edit'

const occasionOptions = [
  'Everyday',
  'Work',
  'Date night',
  'Formal',
  'Weekend',
  'Travel',
  'Workout',
  'Party',
]

function emptyInput(): ClothingItemInput {
  return {
    name: '',
    category: 'Shirts',
    subCategory: '',
    primaryColor: '',
    secondaryColors: [],
    fabric: '',
    pattern: 'Solid',
    season: 'All season',
    suitableSeasons: [],
    formality: 'Casual',
    formalityScore: 2,
    style: 'Casual',
    suitableOccasions: [],
    description: '',
    tags: [],
    image: null,
  }
}

function itemToInput(item: ClothingItem): ClothingItemInput {
  return {
    name: item.name,
    category: item.category,
    subCategory: item.subCategory,
    primaryColor: item.primaryColor,
    secondaryColors: item.secondaryColors,
    fabric: item.fabric,
    pattern: item.pattern,
    season: item.season,
    suitableSeasons: item.suitableSeasons,
    formality: item.formality,
    formalityScore: item.formalityScore,
    style: item.style,
    suitableOccasions: item.suitableOccasions,
    description: item.description,
    tags: item.tags,
    image: null,
  }
}

function listFromCommaSeparated(value: string): string[] {
  return value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
}

function clothingItemDetails(input: ClothingItemInput) {
  const { image, ...details } = input
  void image
  return details
}

function ClothingDialog({
  mode,
  item,
  analysis,
  isSaving,
  isAnalyzing,
  uploadProgress,
  error,
  onClose,
  onEdit,
  onDelete,
  onImageChange,
  onAnalyze,
  onSave,
}: {
  mode: DialogMode
  item: ClothingItem | null
  analysis: ClothingAnalysis | null
  isSaving: boolean
  isAnalyzing: boolean
  uploadProgress: number
  error: string | null
  onClose: () => void
  onEdit: () => void
  onDelete: () => void
  onImageChange: () => void
  onAnalyze: (file: File, applyAnalysis: (analysis: ClothingAnalysis) => void) => void
  onSave: (input: ClothingItemInput) => void
}) {
  const [form, setForm] = useState<ClothingItemInput>(() =>
    item ? itemToInput(item) : emptyInput(),
  )
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const previewUrlRef = useRef<string | null>(null)

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    }
  }, [])

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSaving && !isAnalyzing) onClose()
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [isAnalyzing, isSaving, onClose])

  function updateField<K extends keyof ClothingItemInput>(
    key: K,
    value: ClothingItemInput[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function chooseImage(file: File | null) {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    const objectUrl = file ? URL.createObjectURL(file) : null
    previewUrlRef.current = objectUrl
    setPreviewUrl(objectUrl)
    updateField('image', file)
    onImageChange()
  }

  function applyAnalysis(analysisResult: ClothingAnalysis) {
    const attributes = analysisResult.attributes
    setForm((current) => ({
      ...current,
      name: current.name || attributes.description,
      category: attributes.category,
      subCategory: attributes.subCategory,
      primaryColor: attributes.primaryColor,
      secondaryColors: attributes.secondaryColors,
      fabric: attributes.fabric ?? '',
      pattern: attributes.pattern,
      season: attributes.seasons[0] ?? 'All season',
      suitableSeasons: attributes.seasons,
      formality: attributes.style,
      formalityScore: attributes.formalityScore,
      style: attributes.style,
      suitableOccasions: attributes.occasions,
      description: attributes.description,
    }))
  }

  function startAnalysis() {
    if (form.image) onAnalyze(form.image, applyAnalysis)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSave(form)
  }

  return (
    <div
      className="wardrobe-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSaving && !isAnalyzing) onClose()
      }}
    >
      <section
        aria-labelledby="wardrobe-dialog-title"
        aria-modal="true"
        className={`wardrobe-dialog wardrobe-dialog-${mode}`}
        role="dialog"
      >
        <header className="wardrobe-dialog-header">
          <div>
            <p className="wardrobe-kicker">
              {mode === 'create'
                ? 'A NEW FAVOURITE'
                : mode === 'edit'
                  ? 'YOUR CLOSET'
                  : item?.category}
            </p>
            <h2 id="wardrobe-dialog-title">
              {mode === 'create'
                ? 'Add a piece'
                : mode === 'edit'
                  ? 'Edit details'
                  : item?.name}
            </h2>
          </div>
          <button
            aria-label="Close dialog"
            className="icon-button"
            disabled={isSaving || isAnalyzing}
            onClick={onClose}
            type="button"
          >
            <X size={18} />
          </button>
        </header>

        {mode === 'view' ? (
          item ? (
            <div className="wardrobe-detail">
              <img
                alt={item.name}
                className="wardrobe-detail-image"
                src={item.imageUrl}
              />
              <div className="wardrobe-detail-copy">
                <span className="wardrobe-category-label">{item.category}</span>
                <h3>{item.name}</h3>
                <p>
                  {[item.subCategory, item.fabric, item.pattern]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <div className="wardrobe-detail-colors">
                  <span
                    className="color-swatch"
                    style={{ backgroundColor: item.primaryColor }}
                  />
                  <strong>{item.primaryColor}</strong>
                  {item.secondaryColors.map((color) => (
                    <span className="detail-color-chip" key={color}>
                      {color}
                    </span>
                  ))}
                </div>
                <dl className="wardrobe-detail-facts">
                  <div>
                    <dt>Season</dt>
                    <dd>{item.suitableSeasons.join(', ') || item.season}</dd>
                  </div>
                  <div>
                    <dt>Occasion</dt>
                    <dd>{item.suitableOccasions.join(', ') || 'Any occasion'}</dd>
                  </div>
                  <div>
                    <dt>Style & formality</dt>
                    <dd>
                      {item.style} · {item.formalityScore}/5
                    </dd>
                  </div>
                </dl>
                {item.description && (
                  <p className="wardrobe-visual-description">{item.description}</p>
                )}
                {item.tags.length > 0 && (
                  <div className="wardrobe-tags">
                    {item.tags.map((tag) => (
                      <span key={tag}>#{tag}</span>
                    ))}
                  </div>
                )}
                {error && (
                  <p className="wardrobe-form-error" role="alert">
                    <CircleAlert aria-hidden="true" size={15} /> {error}
                  </p>
                )}
                <div className="wardrobe-detail-actions">
                  <button
                    className="wardrobe-secondary-button"
                    disabled={isSaving}
                    onClick={onDelete}
                    type="button"
                  >
                    <Trash2 aria-hidden="true" size={14} /> Remove
                  </button>
                  <button
                    className="wardrobe-primary-button"
                    disabled={isSaving || isAnalyzing}
                    onClick={onEdit}
                    type="button"
                  >
                    Edit this piece <ChevronDown aria-hidden="true" size={15} />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="wardrobe-dialog-state" role={error ? 'alert' : 'status'}>
              {error ? (
                <CircleAlert aria-hidden="true" size={20} />
              ) : (
                <span className="wardrobe-spinner" />
              )}
              <p>{error ?? 'Loading clothing details…'}</p>
            </div>
          )
        ) : (
          <form className="wardrobe-form" onSubmit={handleSubmit}>
            <div className="wardrobe-form-layout">
              <div className="wardrobe-upload-column">
                <label className="wardrobe-upload">
                  {previewUrl || analysis?.processedImageUrl || item?.imageUrl ? (
                    <img
                      alt="Clothing preview"
                      src={
                        previewUrl ?? analysis?.processedImageUrl ?? item?.imageUrl ?? ''
                      }
                    />
                  ) : (
                    <span className="upload-placeholder">
                      <Upload aria-hidden="true" size={22} />
                      <strong>Choose an image</strong>
                      <small>JPG, PNG, WebP or AVIF · up to 8 MB</small>
                    </span>
                  )}
                  <input
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    aria-label="Clothing image"
                    disabled={isAnalyzing || isSaving}
                    onChange={(event) =>
                      chooseImage(event.currentTarget.files?.[0] ?? null)
                    }
                    required={mode === 'create'}
                    type="file"
                  />
                </label>
                {(previewUrl || analysis?.processedImageUrl || item?.imageUrl) && (
                  <label className="replace-image-control">
                    <Upload aria-hidden="true" size={13} />
                    Replace image
                    <input
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      aria-label="Replace clothing image"
                      disabled={isAnalyzing || isSaving}
                      onChange={(event) =>
                        chooseImage(event.currentTarget.files?.[0] ?? null)
                      }
                      type="file"
                    />
                  </label>
                )}
                {form.image && (
                  <button
                    className="wardrobe-analyze-button"
                    disabled={isAnalyzing || isSaving}
                    onClick={startAnalysis}
                    type="button"
                  >
                    {isAnalyzing ? (
                      <>
                        <span className="wardrobe-spinner" /> Analyzing…
                      </>
                    ) : (
                      <>
                        <Sparkles aria-hidden="true" size={14} />
                        {analysis ? 'Analyze again' : 'Analyze with AI'}
                      </>
                    )}
                  </button>
                )}
                {isAnalyzing && (
                  <div
                    aria-label={`Image upload progress ${uploadProgress}%`}
                    aria-valuemax={100}
                    aria-valuemin={0}
                    aria-valuenow={uploadProgress}
                    className="wardrobe-analysis-progress"
                    role="progressbar"
                  >
                    <span style={{ width: `${uploadProgress}%` }} />
                    <small>
                      {uploadProgress < 35
                        ? `Uploading image · ${uploadProgress}%`
                        : 'Removing background and identifying details…'}
                    </small>
                  </div>
                )}
              </div>
              <div className="wardrobe-fields">
                <label>
                  Item name
                  <input
                    autoFocus
                    maxLength={100}
                    onChange={(event) => updateField('name', event.target.value)}
                    placeholder="e.g. The soft linen shirt"
                    required
                    value={form.name}
                  />
                </label>
                <div className="wardrobe-field-row">
                  <label>
                    Category
                    <select
                      onChange={(event) => updateField('category', event.target.value)}
                      value={form.category}
                    >
                      {clothingCategories.map((category) => (
                        <option key={category}>{category}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Subcategory
                    <input
                      maxLength={60}
                      onChange={(event) => updateField('subCategory', event.target.value)}
                      placeholder="Optional"
                      value={form.subCategory}
                    />
                  </label>
                </div>
                <div className="wardrobe-field-row">
                  <label>
                    Main color
                    <input
                      maxLength={40}
                      onChange={(event) =>
                        updateField('primaryColor', event.target.value)
                      }
                      placeholder="e.g. Olive green"
                      required
                      value={form.primaryColor}
                    />
                  </label>
                  <label>
                    Other colors
                    <input
                      onChange={(event) =>
                        updateField(
                          'secondaryColors',
                          listFromCommaSeparated(event.target.value),
                        )
                      }
                      placeholder="Cream, rust"
                      value={form.secondaryColors.join(', ')}
                    />
                  </label>
                </div>
                <div className="wardrobe-field-row">
                  <label>
                    Primary season
                    <select
                      onChange={(event) => updateField('season', event.target.value)}
                      value={form.season}
                    >
                      {clothingSeasons.map((season) => (
                        <option key={season}>{season}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Style
                    <select
                      onChange={(event) => {
                        updateField('formality', event.target.value)
                        updateField('style', event.target.value)
                      }}
                      value={form.formality}
                    >
                      {[
                        'Casual',
                        'Formal',
                        'Streetwear',
                        'Traditional',
                        'Sporty',
                        'Smart casual',
                        'Business casual',
                        'Other',
                      ].map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="wardrobe-field-row">
                  <label>
                    Formality score
                    <select
                      onChange={(event) =>
                        updateField('formalityScore', Number(event.target.value))
                      }
                      value={form.formalityScore}
                    >
                      {[1, 2, 3, 4, 5].map((value) => (
                        <option key={value} value={value}>
                          {value} / 5
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Fabric (visual estimate)
                    <input
                      maxLength={60}
                      onChange={(event) => updateField('fabric', event.target.value)}
                      placeholder="Verify from the garment label"
                      value={form.fabric}
                    />
                  </label>
                </div>
                <fieldset className="wardrobe-occasion-field">
                  <legend>Suitable seasons</legend>
                  <div className="wardrobe-occasion-options">
                    {clothingSeasons
                      .filter((value) => value !== 'All season')
                      .map((value) => {
                        const selected = form.suitableSeasons.includes(value)
                        return (
                          <button
                            aria-pressed={selected}
                            className={selected ? 'is-selected' : ''}
                            key={value}
                            onClick={() =>
                              updateField(
                                'suitableSeasons',
                                selected
                                  ? form.suitableSeasons.filter(
                                      (seasonValue) => seasonValue !== value,
                                    )
                                  : [...form.suitableSeasons, value],
                              )
                            }
                            type="button"
                          >
                            {value}
                          </button>
                        )
                      })}
                  </div>
                </fieldset>
                <fieldset className="wardrobe-occasion-field">
                  <legend>Suitable occasions</legend>
                  <div className="wardrobe-occasion-options">
                    {occasionOptions.map((value) => {
                      const selected = form.suitableOccasions.includes(value)
                      return (
                        <button
                          aria-pressed={selected}
                          className={selected ? 'is-selected' : ''}
                          key={value}
                          onClick={() =>
                            updateField(
                              'suitableOccasions',
                              selected
                                ? form.suitableOccasions.filter(
                                    (occasion) => occasion !== value,
                                  )
                                : [...form.suitableOccasions, value],
                            )
                          }
                          type="button"
                        >
                          {value}
                        </button>
                      )
                    })}
                  </div>
                </fieldset>
                <div className="wardrobe-field-row">
                  <label>
                    Pattern
                    <input
                      maxLength={60}
                      onChange={(event) => updateField('pattern', event.target.value)}
                      placeholder="Solid, striped…"
                      value={form.pattern}
                    />
                  </label>
                </div>
                <label>
                  Visual description
                  <textarea
                    maxLength={240}
                    onChange={(event) => updateField('description', event.target.value)}
                    placeholder="Describe what stands out about this piece"
                    rows={2}
                    value={form.description}
                  />
                </label>
                <label>
                  Tags
                  <input
                    onChange={(event) =>
                      updateField('tags', listFromCommaSeparated(event.target.value))
                    }
                    placeholder="everyday, favourite"
                    value={form.tags.join(', ')}
                  />
                  <small className="field-hint">Separate tags with commas.</small>
                </label>
              </div>
            </div>
            {analysis && (
              <aside className="wardrobe-ai-summary">
                <div className="wardrobe-ai-summary-heading">
                  <Sparkles aria-hidden="true" size={14} />
                  <strong>AI suggestions are ready</strong>
                  <span>
                    {Math.round(analysis.attributes.confidence * 100)}% confidence
                  </span>
                </div>
                <p>
                  Review and correct every suggestion before saving. Fabric is a visual
                  estimate only—check the garment label for certainty.
                </p>
                {analysis.attributes.uncertainFields.length > 0 && (
                  <small>
                    Worth a closer look: {analysis.attributes.uncertainFields.join(', ')}
                  </small>
                )}
              </aside>
            )}
            {error && (
              <p className="wardrobe-form-error" role="alert">
                <CircleAlert aria-hidden="true" size={15} /> {error}
              </p>
            )}
            <footer className="wardrobe-form-footer">
              <button
                className="wardrobe-secondary-button"
                disabled={isSaving || isAnalyzing}
                onClick={onClose}
                type="button"
              >
                Cancel
              </button>
              <button
                className="wardrobe-primary-button"
                disabled={isSaving}
                type="submit"
              >
                {isSaving
                  ? 'Saving…'
                  : mode === 'create'
                    ? 'Save to my wardrobe'
                    : 'Save changes'}
                {!isSaving && <Check aria-hidden="true" size={15} />}
              </button>
            </footer>
          </form>
        )}
      </section>
    </div>
  )
}

export function WardrobePage() {
  const queryClient = useQueryClient()
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [color, setColor] = useState('')
  const [season, setSeason] = useState('')
  const [occasion, setOccasion] = useState('')
  const [sort, setSort] = useState<'recent' | 'category'>('recent')
  const [page, setPage] = useState(1)
  const [dialogMode, setDialogMode] = useState<DialogMode | null>(null)
  const [activeItemId, setActiveItemId] = useState<string | null>(null)
  const [analysis, setAnalysis] = useState<ClothingAnalysis | null>(null)
  const [analysisError, setAnalysisError] = useState<string | null>(null)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [mutationError, setMutationError] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const wardrobeQueryKey = [
    'wardrobe',
    { page, search, category, color, season, occasion, sort },
  ] as const
  const wardrobeQuery = useQuery({
    queryKey: wardrobeQueryKey,
    queryFn: () =>
      getWardrobe({
        page,
        limit: 12,
        search,
        category: category || undefined,
        color: color || undefined,
        season: season || undefined,
        occasion: occasion || undefined,
        sort,
      }),
  })

  const detailQuery = useQuery({
    queryKey: ['wardrobe-item', activeItemId],
    queryFn: () => getClothingItem(activeItemId!),
    enabled: Boolean(activeItemId),
  })

  const analysisMutation = useMutation({
    mutationFn: ({
      file,
    }: {
      file: File
      applyAnalysis: (analysis: ClothingAnalysis) => void
    }) => analyzeClothing(file, setUploadProgress),
    onSuccess: (result, variables) => {
      setAnalysis(result)
      setAnalysisError(null)
      setUploadProgress(100)
      variables.applyAnalysis(result)
    },
    onError: (error) => {
      setAnalysisError(
        getApiErrorMessage(error, 'Could not analyze this image. Please try again.'),
      )
    },
  })

  const saveMutation = useMutation({
    mutationFn: ({
      id,
      input,
      analysisId,
    }: {
      id: string | null
      input: ClothingItemInput
      analysisId: string | null
    }) => {
      const details = clothingItemDetails(input)
      if (analysisId) {
        return saveAnalyzedClothingItem({
          analysisId,
          ...(id ? { itemId: id } : {}),
          data: details,
        })
      }
      if (id && !input.image) return updateClothingItem(id, input)
      throw new Error('Analyze the selected image before saving this clothing item.')
    },
    onSuccess: async (item) => {
      queryClient.setQueryData(['wardrobe-item', item.id], item)
      await queryClient.invalidateQueries({ queryKey: ['wardrobe'] })
      setAnalysis(null)
      if (activeItemId) {
        await queryClient.invalidateQueries({ queryKey: ['wardrobe-item', activeItemId] })
        setDialogMode('view')
      } else {
        setActiveItemId(item.id)
        setDialogMode('view')
      }
      setMutationError(null)
    },
    onError: (error) =>
      setMutationError(getApiErrorMessage(error, 'Could not save this clothing item.')),
  })

  const deleteMutation = useMutation({
    mutationFn: removeClothingItem,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['wardrobe'] })
      const refreshedWardrobe = queryClient.getQueryData<WardrobeResult>(wardrobeQueryKey)
      if (refreshedWardrobe && page > Math.max(1, refreshedWardrobe.pagination.pages)) {
        setPage(Math.max(1, refreshedWardrobe.pagination.pages))
      }
      setActiveItemId(null)
      setDialogMode(null)
    },
  })

  const data = wardrobeQuery.data
  const activeItem =
    detailQuery.data ?? data?.items.find((item) => item.id === activeItemId) ?? null
  const categoryCount = data?.stats.categories.length ?? 0
  const leadingCategory = data?.stats.categories[0]

  function openCreateDialog() {
    setActiveItemId(null)
    setAnalysis(null)
    setAnalysisError(null)
    setUploadProgress(0)
    analysisMutation.reset()
    setMutationError(null)
    setDialogMode('create')
  }

  function openItem(item: ClothingItem) {
    setActiveItemId(item.id)
    setAnalysis(null)
    setAnalysisError(null)
    setUploadProgress(0)
    analysisMutation.reset()
    setMutationError(null)
    setDialogMode('view')
  }

  function closeDialog() {
    if (
      saveMutation.isPending ||
      deleteMutation.isPending ||
      analysisMutation.isPending
    ) {
      return
    }
    setDialogMode(null)
    setActiveItemId(null)
    setMutationError(null)
  }

  function handleImageChange() {
    setAnalysis(null)
    setAnalysisError(null)
    setUploadProgress(0)
    analysisMutation.reset()
  }

  function handleAnalyze(
    file: File,
    applyAnalysis: (analysis: ClothingAnalysis) => void,
  ) {
    setAnalysis(null)
    setAnalysisError(null)
    setUploadProgress(0)
    analysisMutation.mutate({ file, applyAnalysis })
  }

  function clearFilters() {
    setCategory('')
    setColor('')
    setSeason('')
    setOccasion('')
    setSearchInput('')
    setSearch('')
    setPage(1)
  }

  function handleDelete() {
    if (activeItem && window.confirm(`Remove “${activeItem.name}” from your wardrobe?`)) {
      deleteMutation.mutate(activeItem.id)
    }
  }

  return (
    <main className="wardrobe-page">
      <section className="wardrobe-heading">
        <div>
          <p className="wardrobe-kicker">
            <Sparkles aria-hidden="true" size={13} /> YOUR PERSONAL EDIT
          </p>
          <h1>
            Your wardrobe<span>.</span>
          </h1>
          <p className="wardrobe-intro">Every piece you love, in one thoughtful place.</p>
        </div>
        <button
          className="wardrobe-primary-button add-piece-button"
          onClick={openCreateDialog}
          type="button"
        >
          <Plus aria-hidden="true" size={16} /> Add a piece
        </button>
      </section>

      <section aria-label="Wardrobe statistics" className="wardrobe-stats">
        <article className="wardrobe-stat-card">
          <span>PIECES IN YOUR CLOSET</span>
          <strong>{wardrobeQuery.isLoading ? '—' : (data?.stats.total ?? 0)}</strong>
          <small>all the things you love</small>
        </article>
        <article className="wardrobe-stat-card">
          <span>CATEGORIES</span>
          <strong>{wardrobeQuery.isLoading ? '—' : categoryCount}</strong>
          <small>ways to wear your style</small>
        </article>
        <article className="wardrobe-stat-card wardrobe-stat-highlight">
          <span>YOUR MOST-LOVED CATEGORY</span>
          <strong>{wardrobeQuery.isLoading ? '—' : (leadingCategory?._id ?? '—')}</strong>
          <small>
            {leadingCategory
              ? `${leadingCategory.count} ${leadingCategory.count === 1 ? 'piece' : 'pieces'}`
              : 'Your story starts with one piece'}
          </small>
        </article>
      </section>

      <section aria-label="Wardrobe collection" className="wardrobe-collection">
        <div className="wardrobe-section-heading">
          <div>
            <p className="wardrobe-kicker">THE PIECES THAT MAKE YOU, YOU</p>
            <h2>Your collection</h2>
          </div>
          <span className="wardrobe-result-count">
            {data?.pagination.total ?? 0}{' '}
            {data?.pagination.total === 1 ? 'piece' : 'pieces'}
          </span>
        </div>

        <div className="wardrobe-toolbar">
          <label className="wardrobe-search">
            <Search aria-hidden="true" size={17} />
            <input
              aria-label="Search wardrobe"
              onChange={(event) => {
                setSearchInput(event.target.value)
                setPage(1)
              }}
              placeholder="Search your wardrobe"
              value={searchInput}
            />
            {searchInput && (
              <button
                aria-label="Clear search"
                onClick={() => setSearchInput('')}
                type="button"
              >
                <X size={14} />
              </button>
            )}
          </label>
          <div className="wardrobe-filters">
            <label>
              <Filter aria-hidden="true" size={14} />
              <select
                aria-label="Filter by category"
                onChange={(event) => {
                  setCategory(event.target.value)
                  setPage(1)
                }}
                value={category}
              >
                <option value="">All categories</option>
                {clothingCategories.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="filter-dot" />
              <select
                aria-label="Filter by color"
                onChange={(event) => {
                  setColor(event.target.value)
                  setPage(1)
                }}
                value={color}
              >
                <option value="">All colors</option>
                {[
                  'Black',
                  'Blue',
                  'Brown',
                  'Cream',
                  'Green',
                  'Grey',
                  'Navy',
                  'Red',
                  'White',
                ].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              <Shirt aria-hidden="true" size={14} />
              <select
                aria-label="Filter by season"
                onChange={(event) => {
                  setSeason(event.target.value)
                  setPage(1)
                }}
                value={season}
              >
                <option value="">All seasons</option>
                {clothingSeasons.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              <Sparkles aria-hidden="true" size={14} />
              <select
                aria-label="Filter by occasion"
                onChange={(event) => {
                  setOccasion(event.target.value)
                  setPage(1)
                }}
                value={occasion}
              >
                <option value="">All occasions</option>
                {occasionOptions.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label className="sort-control">
              <ArrowDownWideNarrow aria-hidden="true" size={14} />
              <select
                aria-label="Sort wardrobe"
                onChange={(event) => setSort(event.target.value as 'recent' | 'category')}
                value={sort}
              >
                <option value="recent">Recently added</option>
                <option value="category">Category</option>
              </select>
            </label>
          </div>
        </div>

        {(category || color || season || occasion || search) && (
          <button className="clear-filters-button" onClick={clearFilters} type="button">
            Clear all filters <X aria-hidden="true" size={13} />
          </button>
        )}

        {wardrobeQuery.isError ? (
          <div className="wardrobe-state wardrobe-error-state" role="alert">
            <CircleAlert aria-hidden="true" size={22} />
            <h3>Your wardrobe couldn’t load</h3>
            <p>{getApiErrorMessage(wardrobeQuery.error, 'Please try again.')}</p>
            <button onClick={() => void wardrobeQuery.refetch()} type="button">
              Try again
            </button>
          </div>
        ) : wardrobeQuery.isLoading ? (
          <div aria-label="Loading wardrobe" className="wardrobe-grid">
            {Array.from({ length: 8 }, (_, index) => (
              <div aria-hidden="true" className="wardrobe-skeleton" key={index}>
                <span />
                <i />
                <i />
              </div>
            ))}
          </div>
        ) : data?.items.length ? (
          <>
            <div className="wardrobe-grid">
              {data.items.map((item, index) => (
                <article className="wardrobe-card" key={item.id}>
                  <button
                    aria-label={`View ${item.name}`}
                    className="wardrobe-card-image-button"
                    onClick={() => openItem(item)}
                    type="button"
                  >
                    <img
                      alt={item.name}
                      className="wardrobe-card-image"
                      loading={index > 5 ? 'lazy' : 'eager'}
                      src={item.imageUrl}
                    />
                    <span className="wardrobe-card-view">
                      View piece <ArrowRight size={13} />
                    </span>
                  </button>
                  <div className="wardrobe-card-content">
                    <div className="wardrobe-card-meta">
                      <span>{item.category}</span>
                      <span
                        className="color-swatch"
                        style={{ backgroundColor: item.primaryColor }}
                      />
                    </div>
                    <button
                      className="wardrobe-card-title"
                      onClick={() => openItem(item)}
                      type="button"
                    >
                      {item.name}
                    </button>
                    <p>{[item.primaryColor, item.season].filter(Boolean).join(' · ')}</p>
                  </div>
                </article>
              ))}
              <button
                className="wardrobe-add-card"
                onClick={openCreateDialog}
                type="button"
              >
                <span className="add-card-mark">
                  <Plus size={19} />
                </span>
                <strong>Make room for another</strong>
                <small>Add a piece to your closet</small>
              </button>
            </div>
            {data.pagination.pages > 1 && (
              <nav aria-label="Wardrobe pages" className="wardrobe-pagination">
                <button
                  aria-label="Previous page"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  type="button"
                >
                  <ArrowLeft size={15} /> Previous
                </button>
                <span>
                  Page {page} of {data.pagination.pages}
                </span>
                <button
                  aria-label="Next page"
                  disabled={page >= data.pagination.pages}
                  onClick={() =>
                    setPage((current) => Math.min(data.pagination.pages, current + 1))
                  }
                  type="button"
                >
                  Next <ArrowRight size={15} />
                </button>
              </nav>
            )}
          </>
        ) : (
          <div className="wardrobe-state">
            {data?.stats.total ? (
              <>
                <div className="wardrobe-state-icon">
                  <Search aria-hidden="true" size={21} />
                </div>
                <h3>Nothing in this edit just yet</h3>
                <p>
                  Try a different search or clear the filters to see more of your closet.
                </p>
                <button
                  className="wardrobe-secondary-button"
                  onClick={clearFilters}
                  type="button"
                >
                  Clear filters
                </button>
              </>
            ) : (
              <>
                <div className="wardrobe-state-icon">
                  <Shirt aria-hidden="true" size={21} />
                </div>
                <h3>Your closet, ready for its close-up</h3>
                <p>
                  Add the pieces you reach for, and we’ll help you see your wardrobe in a
                  new light.
                </p>
                <button
                  className="wardrobe-primary-button"
                  onClick={openCreateDialog}
                  type="button"
                >
                  <Plus aria-hidden="true" size={15} /> Add your first piece
                </button>
              </>
            )}
          </div>
        )}
      </section>

      {dialogMode && (
        <ClothingDialog
          error={
            mutationError ??
            analysisError ??
            (detailQuery.isError
              ? getApiErrorMessage(detailQuery.error, 'Could not load this item.')
              : deleteMutation.isError
                ? getApiErrorMessage(deleteMutation.error, 'Could not remove this item.')
                : null)
          }
          isSaving={saveMutation.isPending || deleteMutation.isPending}
          isAnalyzing={analysisMutation.isPending}
          uploadProgress={uploadProgress}
          analysis={analysis}
          item={activeItem}
          key={`${dialogMode}-${activeItemId ?? 'new'}`}
          mode={dialogMode}
          onClose={closeDialog}
          onDelete={handleDelete}
          onEdit={() => {
            setMutationError(null)
            setDialogMode('edit')
          }}
          onImageChange={handleImageChange}
          onAnalyze={handleAnalyze}
          onSave={(input) =>
            saveMutation.mutate({
              id: activeItemId,
              input,
              analysisId: analysis?.analysisId ?? null,
            })
          }
        />
      )}
    </main>
  )
}
