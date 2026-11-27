import { Router } from 'express'
import { authenticate } from '../middleware/authenticate.js'
import {
  deleteClothingItem,
  getClothingItem,
  listClothingItems,
  saveAnalyzedClothingItem,
  updateClothingItem,
} from '../controllers/wardrobe.controller.js'

export const wardrobeRouter = Router()

wardrobeRouter.use(authenticate)
wardrobeRouter.post('/upload', saveAnalyzedClothingItem)
wardrobeRouter.get('/', listClothingItems)
wardrobeRouter.get('/:id', getClothingItem)
wardrobeRouter.put('/:id', updateClothingItem)
wardrobeRouter.delete('/:id', deleteClothingItem)
