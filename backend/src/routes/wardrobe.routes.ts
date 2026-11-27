import { Router } from 'express'
import { authenticate } from '../middleware/authenticate.js'
import { uploadClothingImage } from '../middleware/uploadImage.js'
import {
  createClothingItem,
  deleteClothingItem,
  getClothingItem,
  listClothingItems,
  updateClothingItem,
} from '../controllers/wardrobe.controller.js'

export const wardrobeRouter = Router()

wardrobeRouter.use(authenticate)
wardrobeRouter.post('/', uploadClothingImage.single('image'), createClothingItem)
wardrobeRouter.get('/', listClothingItems)
wardrobeRouter.get('/:id', getClothingItem)
wardrobeRouter.put('/:id', uploadClothingImage.single('image'), updateClothingItem)
wardrobeRouter.delete('/:id', deleteClothingItem)
