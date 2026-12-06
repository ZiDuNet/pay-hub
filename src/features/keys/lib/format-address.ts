/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/

export type AddressForm = 'root' | 'v1'

const TRAILING_V1 = /\/v1\/?$/

/**
 * Switch a base URL between its root form and its `/v1` form.
 *
 * Configuration may already include the trailing segment, so both directions
 * normalise first instead of appending blindly.
 */
export function formatAddress(url: string, form: AddressForm): string {
  const trimmed = url.replace(/\/+$/, '')
  if (form === 'root') {
    return trimmed.replace(TRAILING_V1, '')
  }
  return TRAILING_V1.test(trimmed) ? trimmed : `${trimmed}/v1`
}
