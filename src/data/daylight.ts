import { IST_OFFSET_MS, type Route, type Trek } from './types'

const DAY_MS = 24 * 60 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000

/** Julian date of 1970-01-01T00:00Z. */
const UNIX_EPOCH_JD = 2440587.5

/** Julian date of 2000-01-01T12:00Z. */
const J2000 = 2451545

const RAD = Math.PI / 180

/**
 * The sun's centre 0.833° under a flat horizon: the refraction of the air,
 * and the half width of the disc. Ridges near the route hide the sun earlier.
 */
const HORIZON_ALTITUDE = -0.833

/** The tilt of the Earth's axis, in degrees. */
const OBLIQUITY = 23.4397

/** The sources give only the time up. The plan takes the descent as this share of it. */
const DESCENT_SHARE = 0.6

/** Time left over before sunset: rests, the top, a wrong turn. */
const SPARE_HOURS = 1

/** The start time rounds down to this step, so it is never later than the sums allow. */
const START_STEP_MS = 15 * 60 * 1000

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

const fromJulian = (jd: number) => new Date((jd - UNIX_EPOCH_JD) * DAY_MS)

/** The date in India, as the UTC fields of a `Date`. */
const indiaDate = (time: Date) => new Date(time.getTime() + IST_OFFSET_MS)

/**
 * Sunrise and sunset at a place on the date that `day` has in India. The
 * sunrise equation, good to about a minute. Undefined when the sun stays up
 * or stays down all day, which never happens in India.
 */
export function sunTimes(lat: number, lon: number, day: Date) {
  const local = indiaDate(day)
  const noonUtc = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate(),
    12,
  )
  const days = Math.round(noonUtc / DAY_MS + UNIX_EPOCH_JD - J2000)

  const meanNoon = days - lon / 360
  const anomaly = (357.5291 + 0.98560028 * meanNoon) % 360
  const m = anomaly * RAD
  const centre =
    1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 0.0003 * Math.sin(3 * m)
  const longitude = ((anomaly + centre + 180 + 102.9372) % 360) * RAD
  const transit =
    J2000 + meanNoon + 0.0053 * Math.sin(m) - 0.0069 * Math.sin(2 * longitude)

  const declination = Math.asin(Math.sin(longitude) * Math.sin(OBLIQUITY * RAD))
  const latitude = lat * RAD
  const cosHourAngle =
    (Math.sin(HORIZON_ALTITUDE * RAD) -
      Math.sin(latitude) * Math.sin(declination)) /
    (Math.cos(latitude) * Math.cos(declination))
  if (Math.abs(cosHourAngle) > 1) return undefined

  const halfDay = Math.acos(cosHourAngle) / RAD / 360
  return {
    sunrise: fromJulian(transit - halfDay),
    sunset: fromJulian(transit + halfDay),
  }
}

/**
 * The hours a route needs from the base and back: the slow end of the
 * ascent, a descent of `DESCENT_SHARE` of that, rounded up to half an hour,
 * and `SPARE_HOURS`. It needs no date, so the static export can show it.
 */
export function dayBudget(route: Route) {
  const ascentHours = route.ascentHours[1]
  const descentHours = Math.ceil(ascentHours * DESCENT_SHARE * 2) / 2
  return { ascentHours, descentHours, spareHours: SPARE_HOURS }
}

export interface DaylightPlan {
  sunrise: Date
  sunset: Date
  /** The latest start from the base that gets the reader down before sunset. */
  startBy: Date
  /** False when the start must come before sunrise. */
  fitsInDaylight: boolean
}

/** The day of a route on the date that `day` has in India. */
export function daylightPlan(
  trek: Trek,
  route: Route,
  day: Date,
): DaylightPlan | undefined {
  const sun = sunTimes(trek.lat, trek.lon, day)
  if (!sun) return undefined

  const { ascentHours, descentHours, spareHours } = dayBudget(route)
  const needMs = (ascentHours + descentHours + spareHours) * HOUR_MS
  const startBy = new Date(
    Math.floor((sun.sunset.getTime() - needMs) / START_STEP_MS) *
      START_STEP_MS,
  )

  return { ...sun, startBy, fitsInDaylight: startBy >= sun.sunrise }
}

const pad = (value: number) => String(value).padStart(2, '0')

/**
 * The time in India, on a 24-hour clock: `06:58`. It rounds to the minute.
 * A trek is in India, so a reader abroad still sees the time on the hill.
 */
export function clockTime(time: Date) {
  const local = indiaDate(new Date(Math.round(time.getTime() / 60000) * 60000))
  return `${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`
}

/** The date in India: `4 DEC`. */
export function dayLabel(time: Date) {
  const local = indiaDate(time)
  return `${local.getUTCDate()} ${MONTHS[local.getUTCMonth()]}`
}
