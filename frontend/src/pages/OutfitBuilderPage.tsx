import { useMemo, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Check,
  CircleAlert,
  Heart,
  GripVertical,
  Plus,
  RotateCcw,
  Save,
  Shirt,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  createCustomOutfit,
  customOutfitSlotNames,
  deleteCustomOutfit,
  getCustomOutfits,
  recordCustomOutfitWorn,
  setCustomOutfitFavorite,
  updateCustomOutfit,
  type CustomOutfit,
  type CustomOutfitInput,
  type CustomOutfitSlotItemIds,
  type CustomOutfitSlotName,
  type OutfitGenerationInput,
  outfitOccasions,
} from '../services/outfits'
import { getWardrobe, type ClothingItem } from '../services/wardrobe'
import { calculateCustomOutfitScore } from '../utils/customOutfitScore'
import { getApiErrorMessage } from '../utils/apiError'
import './OutfitBuilderPage.css'

type BuilderSlots = Record<CustomOutfitSlotName, ClothingItem | null>

const EMPTY_WARDROBE: ClothingItem[] = []

const slotLabels: Record<CustomOutfitSlotName, string> = {
  top: 'Top',
  bottom: 'Bottom',
  outerwear: 'Outerwear',
  footwear: 'Footwear',
  accessories: 'Accessories',
}

const slotCategories: Record<
  CustomOutfitSlotName,
  ReadonlySet<ClothingItem['category']>
> = {
  top: new Set(['Shirts', 'T-shirts', 'Hoodies', 'Sweaters', 'Ethnic wear', 'Dresses']),
  bottom: new Set(['Trousers', 'Jeans', 'Ethnic wear']),
  outerwear: new Set(['Jackets', 'Hoodies', 'Sweaters']),
  footwear: new Set(['Shoes', 'Sneakers']),
  accessories: new Set(['Accessories']),
}

function emptySlots(): BuilderSlots {
  return {
    top: null,
    bottom: null,
    outerwear: null,
    footwear: null,
    accessories: null,
  }
}

async function getAllWardrobeItems(): Promise<ClothingItem[]> {
  const firstPage = await getWardrobe({ page: 1, limit: 48, sort: 'recent' })
  if (firstPage.pagination.pages <= 1) return firstPage.items
  const remainingPages = await Promise.all(
    Array.from({ length: firstPage.pagination.pages - 1 }, (_, index) =>
      getWardrobe({ page: index + 2, limit: 48, sort: 'recent' }),
    ),
  )
  return [...firstPage.items, ...remainingPages.flatMap((page) => page.items)]
}

function toInputSlots(slots: BuilderSlots): CustomOutfitSlotItemIds {
  return {
    top: slots.top?.id ?? null,
    bottom: slots.bottom?.id ?? null,
    outerwear: slots.outerwear?.id ?? null,
    footwear: slots.footwear?.id ?? null,
    accessories: slots.accessories?.id ?? null,
  }
}

function isCustomOutfitSlotName(value: string): value is CustomOutfitSlotName {
  return customOutfitSlotNames.some((slot) => slot === value)
}

function localDateInputValue(): string {
  const date = new Date()
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10)
}

function isOutfitOccasion(value: string): value is OutfitGenerationInput['occasion'] {
  return outfitOccasions.some((occasion) => occasion === value)
}

function DragWardrobeItem({
  item,
  onAdd,
}: {
  item: ClothingItem
  onAdd: (item: ClothingItem) => void
}) {
  const {
    attributes,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    isDragging,
  } = useDraggable({ id: item.id, data: { itemId: item.id } })

  return (
    <article
      aria-label={`Drag ${item.name} to an outfit slot`}
      className={`builder-item${isDragging ? ' is-dragging' : ''}`}
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
    >
      <img alt="" loading="lazy" src={item.imageUrl} />
      <div className="builder-item-info">
        <strong>{item.name}</strong>
        <span>{item.category}</span>
      </div>
      <button
        aria-label={`Drag ${item.name}`}
        className="builder-drag-handle"
        ref={setActivatorNodeRef}
        type="button"
        {...attributes}
        {...listeners}
      >
        <GripVertical aria-hidden="true" size={14} />
      </button>
      <button
        aria-label={`Add ${item.name} to outfit`}
        className="builder-item-add"
        onClick={(event) => {
          event.stopPropagation()
          onAdd(item)
        }}
        onPointerDown={(event) => event.stopPropagation()}
        type="button"
      >
        <Plus aria-hidden="true" size={14} />
      </button>
    </article>
  )
}

function OutfitSlot({
  name,
  item,
  onRemove,
}: {
  name: CustomOutfitSlotName
  item: ClothingItem | null
  onRemove: (name: CustomOutfitSlotName) => void
}) {
  const { isOver, setNodeRef } = useDroppable({ id: `slot-${name}` })

  return (
    <section
      aria-label={`${slotLabels[name]} outfit slot`}
      className={`builder-slot${isOver ? ' is-over' : ''}${item ? ' has-item' : ''}`}
      ref={setNodeRef}
    >
      <div className="builder-slot-heading">
        <span>{slotLabels[name]}</span>
        {item && (
          <button
            aria-label={`Remove ${item.name} from ${slotLabels[name]}`}
            className="builder-remove-item"
            onClick={() => onRemove(name)}
            type="button"
          >
            <X aria-hidden="true" size={14} />
          </button>
        )}
      </div>
      {item ? (
        <div className="builder-slot-piece">
          <img alt={item.name} src={item.imageUrl} />
          <strong>{item.name}</strong>
          <span>{item.primaryColor}</span>
        </div>
      ) : (
        <div className="builder-slot-empty">
          <Plus aria-hidden="true" size={17} />
          <span>Drop or add a piece</span>
        </div>
      )}
    </section>
  )
}

export function OutfitBuilderPage() {
  const queryClient = useQueryClient()
  const [slots, setSlots] = useState<BuilderSlots>(emptySlots)
  const [search, setSearch] = useState('')
  const [outfitName, setOutfitName] = useState('My new outfit')
  const [selectedOutfitId, setSelectedOutfitId] = useState<string | null>(null)
  const [activeItem, setActiveItem] = useState<ClothingItem | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [wearDate, setWearDate] = useState(localDateInputValue)
  const [wearOccasion, setWearOccasion] =
    useState<OutfitGenerationInput['occasion']>('College')

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  )
  const wardrobeQuery = useQuery({
    queryKey: ['wardrobe', 'outfit-builder'],
    queryFn: getAllWardrobeItems,
  })
  const customOutfitsQuery = useQuery({
    queryKey: ['custom-outfits'],
    queryFn: getCustomOutfits,
  })
  const saveMutation = useMutation({
    mutationFn: ({ id, input }: { id: string | null; input: CustomOutfitInput }) =>
      id ? updateCustomOutfit(id, input) : createCustomOutfit(input),
    onSuccess: (outfit) => {
      setSelectedOutfitId(outfit.id)
      setOutfitName(outfit.name)
      setMessage('Your outfit is saved.')
      setError(null)
      void queryClient.invalidateQueries({ queryKey: ['custom-outfits'] })
    },
    onError: (saveError) => {
      setError(getApiErrorMessage(saveError, 'Unable to save this outfit.'))
    },
  })
  const deleteMutation = useMutation({
    mutationFn: deleteCustomOutfit,
    onSuccess: (_, deletedId) => {
      if (selectedOutfitId === deletedId) resetBuilder()
      setMessage('Saved outfit deleted.')
      void queryClient.invalidateQueries({ queryKey: ['custom-outfits'] })
    },
    onError: (deleteError) => {
      setError(getApiErrorMessage(deleteError, 'Unable to delete this outfit.'))
    },
  })
  const favoriteMutation = useMutation({
    mutationFn: ({ id, favorite }: { id: string; favorite: boolean }) =>
      setCustomOutfitFavorite(id, favorite),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['custom-outfits'] })
      void queryClient.invalidateQueries({ queryKey: ['analytics-dashboard'] })
    },
    onError: (favoriteError) => {
      setError(getApiErrorMessage(favoriteError, 'Unable to update this favorite.'))
    },
  })
  const wearMutation = useMutation({
    mutationFn: (id: string) =>
      recordCustomOutfitWorn(id, {
        wornAt: new Date(`${wearDate}T12:00:00`).toISOString(),
        occasion: wearOccasion,
      }),
    onSuccess: () => {
      setMessage('Wear added to your outfit history.')
      setError(null)
      void queryClient.invalidateQueries({ queryKey: ['analytics-dashboard'] })
    },
    onError: (wearError) => {
      setError(getApiErrorMessage(wearError, 'Unable to record this wear.'))
    },
  })

  const wardrobeItems = wardrobeQuery.data ?? EMPTY_WARDROBE
  const filteredItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    if (!query) return wardrobeItems
    return wardrobeItems.filter((item) =>
      [item.name, item.category, item.primaryColor].some((value) =>
        value.toLocaleLowerCase().includes(query),
      ),
    )
  }, [search, wardrobeItems])
  const score = calculateCustomOutfitScore(slots)
  const occupiedSlots = customOutfitSlotNames.filter(
    (slot) => slots[slot] !== null,
  ).length
  const selectedOutfit = customOutfitsQuery.data?.outfits.find(
    (outfit) => outfit.id === selectedOutfitId,
  )

  function addItemToSlot(item: ClothingItem, targetSlot?: CustomOutfitSlotName) {
    const compatibleSlots = customOutfitSlotNames.filter((slot) =>
      slotCategories[slot].has(item.category),
    )
    if (targetSlot && !compatibleSlots.includes(targetSlot)) {
      setMessage(`${item.category} does not fit the ${slotLabels[targetSlot]} slot.`)
      return
    }
    const slot =
      targetSlot ??
      compatibleSlots.find((candidate) => slots[candidate] === null) ??
      compatibleSlots[0]
    if (!slot) {
      setMessage(`${item.category} does not fit an available outfit slot.`)
      return
    }

    setSlots((current) => {
      const next = { ...current }
      for (const existingSlot of customOutfitSlotNames) {
        if (next[existingSlot]?.id === item.id) next[existingSlot] = null
      }
      next[slot] = item
      return next
    })
    setMessage(`${item.name} added to ${slotLabels[slot].toLocaleLowerCase()}.`)
    setError(null)
  }

  function removeItemFromSlot(slot: CustomOutfitSlotName) {
    setSlots((current) => ({ ...current, [slot]: null }))
    setMessage(`${slotLabels[slot]} cleared.`)
  }

  function resetBuilder() {
    setSlots(emptySlots())
    setOutfitName('My new outfit')
    setSelectedOutfitId(null)
    setMessage('The outfit canvas is clear.')
    setError(null)
  }

  function loadSavedOutfit(outfit: CustomOutfit) {
    const itemsById = new Map(wardrobeItems.map((item) => [item.id, item]))
    setSlots({
      top: outfit.slots.top ? (itemsById.get(outfit.slots.top.id) ?? null) : null,
      bottom: outfit.slots.bottom
        ? (itemsById.get(outfit.slots.bottom.id) ?? null)
        : null,
      outerwear: outfit.slots.outerwear
        ? (itemsById.get(outfit.slots.outerwear.id) ?? null)
        : null,
      footwear: outfit.slots.footwear
        ? (itemsById.get(outfit.slots.footwear.id) ?? null)
        : null,
      accessories: outfit.slots.accessories
        ? (itemsById.get(outfit.slots.accessories.id) ?? null)
        : null,
    })
    setOutfitName(outfit.name)
    setSelectedOutfitId(outfit.id)
    setMessage(`Editing “${outfit.name}”.`)
    setError(null)
  }

  function saveOutfit() {
    if (occupiedSlots === 0) {
      setError('Add at least one wardrobe piece before saving.')
      return
    }
    saveMutation.mutate({
      id: selectedOutfitId,
      input: { name: outfitName, slots: toInputSlots(slots) },
    })
  }

  function handleDragEnd(event: DragEndEvent) {
    const itemId = String(event.active.id)
    const item = wardrobeItems.find((candidate) => candidate.id === itemId)
    const overId = event.over ? String(event.over.id) : ''
    setActiveItem(null)
    if (!item || !overId.startsWith('slot-')) return
    const slot = overId.slice('slot-'.length)
    if (!isCustomOutfitSlotName(slot)) return
    addItemToSlot(item, slot)
  }

  return (
    <main className="outfit-builder-page">
      <header className="builder-heading">
        <div>
          <p className="builder-eyebrow">
            <Sparkles aria-hidden="true" size={14} /> THE OUTFIT STUDIO
          </p>
          <h1>
            Make it <em>your own.</em>
          </h1>
          <p>Move pieces from your wardrobe onto the canvas, then save the look.</p>
        </div>
        <Link className="builder-recommendations-link" to="/outfits">
          <Sparkles aria-hidden="true" size={15} /> Get outfit ideas
        </Link>
      </header>

      <section aria-label="Saved outfits and controls" className="builder-toolbar">
        <label className="builder-outfit-name">
          Outfit name
          <input
            maxLength={60}
            onChange={(event) => setOutfitName(event.target.value)}
            value={outfitName}
          />
        </label>
        <label className="builder-saved-select">
          Saved outfits
          <select
            onChange={(event) => {
              const outfit = customOutfitsQuery.data?.outfits.find(
                (savedOutfit) => savedOutfit.id === event.target.value,
              )
              if (outfit) loadSavedOutfit(outfit)
              else if (!event.target.value) resetBuilder()
            }}
            value={selectedOutfitId ?? ''}
          >
            <option value="">Start a new outfit</option>
            {(customOutfitsQuery.data?.outfits ?? []).map((outfit) => (
              <option key={outfit.id} value={outfit.id}>
                {outfit.name}
              </option>
            ))}
          </select>
        </label>
        <button
          className="builder-save-button"
          disabled={saveMutation.isPending || !outfitName.trim()}
          onClick={saveOutfit}
          type="button"
        >
          {selectedOutfitId ? <Check size={15} /> : <Save size={15} />}
          {saveMutation.isPending
            ? 'Saving…'
            : selectedOutfitId
              ? 'Save changes'
              : 'Save outfit'}
        </button>
        <button className="builder-reset-button" onClick={resetBuilder} type="button">
          <RotateCcw aria-hidden="true" size={14} /> Clear
        </button>
        {selectedOutfit && (
          <button
            aria-label={`Delete ${selectedOutfit.name}`}
            className="builder-delete-button"
            disabled={deleteMutation.isPending}
            onClick={() => deleteMutation.mutate(selectedOutfit.id)}
            type="button"
          >
            <Trash2 aria-hidden="true" size={15} />
          </button>
        )}
      </section>

      {customOutfitsQuery.data?.outfits.length ? (
        <section aria-label="Saved outfit history controls" className="builder-history">
          <div className="builder-section-heading">
            <div>
              <p className="builder-eyebrow">KEEP YOUR FAVORITES CLOSE</p>
              <h2>Saved looks</h2>
            </div>
            <div className="builder-history-fields">
              <label>
                Wear date
                <input
                  max={localDateInputValue()}
                  onChange={(event) => setWearDate(event.target.value)}
                  type="date"
                  value={wearDate}
                />
              </label>
              <label>
                Occasion
                <select
                  onChange={(event) => {
                    if (isOutfitOccasion(event.target.value)) {
                      setWearOccasion(event.target.value)
                    }
                  }}
                  value={wearOccasion}
                >
                  {outfitOccasions.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          <div className="builder-history-list">
            {customOutfitsQuery.data.outfits.map((outfit) => (
              <article className="builder-history-row" key={outfit.id}>
                <button
                  className="builder-history-edit"
                  onClick={() => loadSavedOutfit(outfit)}
                  type="button"
                >
                  <strong>{outfit.name}</strong>
                  <span>{outfit.score} / 100 · edit look</span>
                </button>
                <button
                  aria-label={`${outfit.isFavorite ? 'Remove' : 'Add'} ${outfit.name} ${outfit.isFavorite ? 'from' : 'to'} favorites`}
                  aria-pressed={outfit.isFavorite}
                  className={`builder-history-favorite${outfit.isFavorite ? ' is-favorite' : ''}`}
                  disabled={favoriteMutation.isPending}
                  onClick={() =>
                    favoriteMutation.mutate({
                      id: outfit.id,
                      favorite: !outfit.isFavorite,
                    })
                  }
                  type="button"
                >
                  <Heart aria-hidden="true" size={16} />
                </button>
                <button
                  className="builder-history-wear"
                  disabled={wearMutation.isPending || !wearDate}
                  onClick={() => wearMutation.mutate(outfit.id)}
                  type="button"
                >
                  {wearMutation.isPending ? 'Saving…' : 'Record wear'}
                </button>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {(error || wardrobeQuery.isError || customOutfitsQuery.isError) && (
        <p className="builder-alert" role="alert">
          <CircleAlert aria-hidden="true" size={15} />
          {error ??
            getApiErrorMessage(
              wardrobeQuery.error ?? customOutfitsQuery.error,
              'Unable to load your outfit studio.',
            )}
        </p>
      )}
      {message && (
        <p aria-live="polite" className="builder-status">
          {message}
        </p>
      )}

      <DndContext
        collisionDetection={(args) => {
          const pointerCollisions = pointerWithin(args)
          return pointerCollisions.length > 0 ? pointerCollisions : rectIntersection(args)
        }}
        onDragCancel={() => setActiveItem(null)}
        onDragEnd={handleDragEnd}
        onDragStart={({ active }) => {
          const item = wardrobeItems.find(
            (candidate) => candidate.id === String(active.id),
          )
          setActiveItem(item ?? null)
          setMessage(item ? `Move ${item.name} to an outfit slot.` : null)
        }}
        sensors={sensors}
      >
        <div className="builder-workspace">
          <aside aria-label="Your wardrobe" className="builder-wardrobe">
            <div className="builder-section-heading">
              <div>
                <p className="builder-eyebrow">YOUR PIECES</p>
                <h2>Wardrobe</h2>
              </div>
              <span>{wardrobeItems.length} pieces</span>
            </div>
            <label className="builder-search">
              <span>Search your wardrobe</span>
              <input
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search pieces or colors"
                value={search}
              />
            </label>
            {wardrobeQuery.isLoading ? (
              <p className="builder-empty">Loading your wardrobe…</p>
            ) : wardrobeItems.length === 0 ? (
              <div className="builder-empty">
                <Shirt aria-hidden="true" size={24} />
                <strong>Your studio is waiting for its first pieces.</strong>
                <Link to="/wardrobe">Add to wardrobe</Link>
              </div>
            ) : filteredItems.length === 0 ? (
              <p className="builder-empty">No pieces match that search.</p>
            ) : (
              <div className="builder-item-list">
                {filteredItems.map((item) => (
                  <DragWardrobeItem item={item} key={item.id} onAdd={addItemToSlot} />
                ))}
              </div>
            )}
          </aside>

          <section aria-label="Outfit canvas" className="builder-canvas">
            <div className="builder-section-heading">
              <div>
                <p className="builder-eyebrow">BUILD YOUR LOOK</p>
                <h2>Outfit canvas</h2>
              </div>
              <span>{occupiedSlots} / 5 slots</span>
            </div>
            <p className="builder-canvas-hint">
              Drag a piece onto a slot, or tap the plus button to add it. Drop another
              piece into an occupied slot to replace it.
            </p>
            <div className="builder-slots">
              {customOutfitSlotNames.map((slot) => (
                <OutfitSlot
                  item={slots[slot]}
                  key={slot}
                  name={slot}
                  onRemove={removeItemFromSlot}
                />
              ))}
            </div>
            {occupiedSlots === 0 ? (
              <div className="builder-canvas-empty">
                <span>01</span>
                <strong>Start with a piece you love.</strong>
                <p>Your canvas will come together here.</p>
              </div>
            ) : (
              <div aria-live="polite" className="builder-score">
                <div>
                  <span>COMPATIBILITY</span>
                  <strong>{score}</strong>
                  <span>/ 100</span>
                </div>
                <div
                  aria-label={`Outfit compatibility ${score} out of 100`}
                  className="builder-score-track"
                  role="meter"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={score}
                >
                  <span style={{ width: `${score}%` }} />
                </div>
                <p>
                  {score >= 80
                    ? 'A considered combination, ready to wear.'
                    : 'Try adding footwear and pieces with a similar level of formality.'}
                </p>
              </div>
            )}
          </section>

          <aside aria-label="Saved outfit details" className="builder-preview">
            <p className="builder-eyebrow">YOUR EDIT</p>
            <h2>{outfitName || 'Untitled outfit'}</h2>
            <p className="builder-preview-copy">
              {occupiedSlots
                ? `${occupiedSlots} carefully chosen ${occupiedSlots === 1 ? 'piece' : 'pieces'}`
                : 'A blank canvas, full of possibility.'}
            </p>
            <div className="builder-preview-list">
              {customOutfitSlotNames.map((slot) => (
                <div className="builder-preview-row" key={slot}>
                  <span>{slotLabels[slot]}</span>
                  <strong>{slots[slot]?.name ?? '—'}</strong>
                </div>
              ))}
            </div>
            <button
              className="builder-save-button builder-preview-save"
              disabled={
                occupiedSlots === 0 || saveMutation.isPending || !outfitName.trim()
              }
              onClick={saveOutfit}
              type="button"
            >
              <Save aria-hidden="true" size={15} />
              {selectedOutfitId ? 'Save changes' : 'Save this outfit'}
            </button>
          </aside>
        </div>
        <DragOverlay>
          {activeItem ? (
            <div className="builder-drag-overlay">
              <img alt="" src={activeItem.imageUrl} />
              <strong>{activeItem.name}</strong>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </main>
  )
}
