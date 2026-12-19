/** Convert Steam appdetails payloads into the renderer's stable game model. */
function normalizeDetails(appid, d) {
  const price = d.price_overview
    ? {
        currency: d.price_overview.currency,
        initial: d.price_overview.initial,
        final: d.price_overview.final,
        discount: d.price_overview.discount_percent,
        initialFormatted: d.price_overview.initial_formatted,
        finalFormatted: d.price_overview.final_formatted,
      }
    : d.is_free
      ? { currency: '', initial: 0, final: 0, discount: 0, initialFormatted: '免费', finalFormatted: '免费 play' }
      : null

  return {
    appid,
    name: d.name || '',
    headerImage: d.header_image || '',
    shortDescription: (d.short_description || '').replace(/<[^>]+>/g, '').trim(),
    developers: d.developers || [],
    releaseDate: d.release_date?.date || '',
    price,
    genres: (d.genres || []).map((g) => g.description),
    screenshots: (d.screenshots || []).map((s) => s.path_full || s.path_thumbnail),
    movies: (d.movies || []).map((m) => ({
      id: m.id,
      name: m.name || '',
      thumbnail: m.thumbnail || '',
      mp4: m.mp4?.['480'] || m.mp4?.max || '',
      webm: m.webm?.['480'] || m.webm?.max || '',
    })),
    achievementsTotal: d.achievements?.total || 0,
    metascore: d.metacritic?.score || null,
    platforms: d.platforms || {},
  }
}


module.exports = { normalizeDetails }
