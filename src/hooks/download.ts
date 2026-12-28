interface HostDownloads { save(f: { filename: string; data: Blob }): Promise<unknown> }
type Host = { claude?: { use?: (n: string) => Promise<HostDownloads | null> } }

const host = (window as unknown as Host).claude
let hosted: HostDownloads | null = null
host?.use?.('downloads').then((d) => { hosted = d }, () => {})

/** Save a file. Uses the host's download service when DayPivot runs embedded. */
export async function download(filename: string, text: string, type: string) {
  const data = new Blob([text], { type })
  if (hosted) { await hosted.save({ filename, data }); return }
  const url = URL.createObjectURL(data)
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
