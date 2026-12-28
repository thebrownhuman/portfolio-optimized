import { orderLand } from './Game/Land/orders.js'

// The land takes seconds to work out, so it begins before the game has even arrived
Promise.allSettled(orderLand())

import('./main.js')
