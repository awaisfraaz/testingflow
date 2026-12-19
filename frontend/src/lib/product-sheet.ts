import { catalogKey, categorySpecifications, type ProductDetails } from './catalog'

export interface ProductSheetRow {
  rowNumber: number
  details: ProductDetails
  openingStock: number
}

const requiredColumns = ['SKU', 'Product name', 'Brand', 'Category', 'Wholesale price']
const optionalColumns = ['Selling unit', 'Pieces per carton', 'Opening stock', 'Reorder point', 'Compatible devices']
const maxFileSize = 2 * 1024 * 1024
const maxProducts = 1000

export const productSheetTemplate = [requiredColumns.concat(optionalColumns).join(','), ''].join('\r\n')
export const productSheetCategories = Object.keys(categorySpecifications)

const columnAliases: Record<string, string> = {
  name: 'product name',
  'price wholesale': 'wholesale price',
  pricewholesale: 'wholesale price',
  'wholesale price (pkr)': 'wholesale price',
  unit: 'selling unit',
  unitspercarton: 'pieces per carton',
  openingstock: 'opening stock',
  reorderpoint: 'reorder point',
  compatibility: 'compatible devices',
}

function columnKey(value: string) {
  const key = catalogKey(value.replace(/_/g, ' '))
  return Object.prototype.hasOwnProperty.call(columnAliases, key) ? columnAliases[key] : key
}

function cellText(value: unknown) {
  return value == null ? '' : String(value).trim()
}

function quantity(value: string) {
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : NaN
}

function parseRows(sheet: unknown[][]): ProductSheetRow[] {
  const headerIndex = sheet.findIndex((row) => row.some((cell) => cellText(cell)))
  if (headerIndex === -1) throw new Error('The sheet is empty.')

  const columns = new Map<string, number>()
  sheet[headerIndex].forEach((value, index) => {
    const key = columnKey(cellText(value))
    if (!key) return
    if (columns.has(key)) throw new Error('The sheet has two columns named ' + JSON.stringify(cellText(value)) + '.')
    columns.set(key, index)
  })
  const missing = requiredColumns.filter((label) => !columns.has(columnKey(label)))
  if (missing.length) throw new Error('Missing columns: ' + missing.join(', ') + '.')

  const products: ProductSheetRow[] = []
  const seen = new Set<string>()
  for (let index = headerIndex + 1; index < sheet.length; index++) {
    const row = sheet[index]
    if (!row.some((cell) => cellText(cell))) continue
    if (products.length === maxProducts) throw new Error('A sheet can contain up to 1,000 products.')

    const rowNumber = index + 1
    const cell = (label: string) => {
      const position = columns.get(columnKey(label))
      return position === undefined ? '' : cellText(row[position])
    }
    function fail(message: string): never {
      throw new Error('Row ' + rowNumber + ': ' + message)
    }
    const sku = cell('SKU').toUpperCase()
    const name = cell('Product name')
    const brand = cell('Brand')
    const category = productSheetCategories.find((item) => catalogKey(item) === catalogKey(cell('Category')))
    if (!/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(sku)) fail('Enter a valid SKU of up to 40 letters, digits, dots, hyphens or underscores.')
    if (seen.has(sku)) fail('SKU ' + sku + ' is repeated in this sheet.')
    if (!name || name.length > 120) fail('Enter a product name of up to 120 characters.')
    if (!brand || brand.length > 60) fail('Enter a brand of up to 60 characters.')
    if (category === undefined) fail('Choose a category from the list shown in the upload dialog.')

    const unit = catalogKey(cell('Selling unit')) || 'piece'
    if (unit !== 'piece' && unit !== 'carton') fail('Selling unit must be Piece or Carton.')
    const unitsPerCarton = unit === 'carton' ? quantity(cell('Pieces per carton')) : 1
    if (!Number.isSafeInteger(unitsPerCarton) || unitsPerCarton < 1) fail('Enter a positive whole number for pieces per carton.')
    const price = cell('Wholesale price')
    if (!/^\d+(\.\d{1,2})?$/.test(price) || !Number.isFinite(Number(price))) fail('Enter a wholesale price in PKR with up to two decimal places.')
    const openingStock = quantity(cell('Opening stock') || '0')
    const reorderPoint = quantity(cell('Reorder point') || '0')
    if (!Number.isSafeInteger(openingStock) || !Number.isSafeInteger(reorderPoint)) {
      fail('Opening stock and reorder point must be whole numbers of zero or more.')
    }

    const compatibility = cell('Compatible devices')
    if (compatibility.length > 250) fail('Compatible devices must be 250 characters or fewer.')
    const specifications: Record<string, string> = {}
    for (const label of categorySpecifications[category]) {
      const value = cell(label)
      if (value.length > 80) fail(label + ' must be 80 characters or fewer.')
      if (value) specifications[label] = value
    }
    seen.add(sku)
    products.push({
      rowNumber,
      openingStock,
      details: {
        sku, name, brand, category, unit,
        unitsPerCarton, priceWholesale: Number(price), reorderPoint,
        compatibility: compatibility.split(','), specifications,
      },
    })
  }
  if (!products.length) throw new Error('Add at least one product row below the column headers.')
  return products
}

export async function readProductSheet(file: File): Promise<ProductSheetRow[]> {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (extension !== 'csv' && extension !== 'xlsx') throw new Error('Choose a CSV or Excel (.xlsx) file.')
  if (!file.size) throw new Error('The file is empty.')
  if (file.size > maxFileSize) throw new Error('Choose a file no larger than 2 MB.')

  if (extension === 'csv') {
    const { default: Papa } = await import('papaparse')
    const { data, errors } = Papa.parse<string[]>(await file.text(), { delimitersToGuess: [',', ';', '\t'] })
    const error = errors.find((issue) => issue.code !== 'UndetectableDelimiter')
    if (error) {
      const location = error.row === undefined ? 'The CSV file' : 'CSV row ' + (error.row + 1)
      throw new Error(location + ' could not be read. Check the quotation marks and separators.')
    }
    return parseRows(data)
  }

  const { readSheet } = await import('read-excel-file/browser')
  let rows: unknown[][]
  try {
    rows = await readSheet(file)
  } catch {
    throw new Error('The Excel file could not be read. Save it as .xlsx again or export it as CSV.')
  }
  return parseRows(rows)
}
