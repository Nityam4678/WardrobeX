import rateLimit from 'express-rate-limit'
import { Router } from 'express'
import {
  createCustomOutfit,
  deleteCustomOutfit,
  getCustomOutfit,
  listCustomOutfits,
  recordCustomOutfitWorn,
  setCustomOutfitFavorite,
  updateCustomOutfit,
} from '../controllers/customOutfits.controller.js'
import {
  generateOutfits,
  getOutfitRecommendations,
  markOutfitWorn,
  setOutfitRecommendationFavorite,
} from '../controllers/outfits.controller.js'
import { authenticate } from '../middleware/authenticate.js'

export const outfitsRouter = Router()

outfitsRouter.use(authenticate)
outfitsRouter.post(
  '/generate',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
  }),
  generateOutfits,
)
outfitsRouter.get('/recommendations', getOutfitRecommendations)
outfitsRouter.post('/recommendations/:id/worn', markOutfitWorn)
outfitsRouter.patch('/recommendations/:id/favorite', setOutfitRecommendationFavorite)
outfitsRouter.get('/', listCustomOutfits)
outfitsRouter.post('/', createCustomOutfit)
outfitsRouter.post('/:id/worn', recordCustomOutfitWorn)
outfitsRouter.patch('/:id/favorite', setCustomOutfitFavorite)
outfitsRouter.get('/:id', getCustomOutfit)
outfitsRouter.put('/:id', updateCustomOutfit)
outfitsRouter.delete('/:id', deleteCustomOutfit)
