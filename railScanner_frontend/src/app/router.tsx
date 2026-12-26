import { createBrowserRouter } from 'react-router-dom'
import HomePage from '../pages/HomePage'
import NotFound from '../pages/NotFound'
import StationPage from '../pages/StationPage'
import TrainPage from '../pages/TrainPage'

export const router = createBrowserRouter([
  { path: '/', element: <HomePage /> },
  { path: '/train/:trainNumber', element: <TrainPage /> },
  { path: '/station/:stationCode', element: <StationPage /> },
  { path: '*', element: <NotFound /> },
])
