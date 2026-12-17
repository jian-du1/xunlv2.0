/* 寻律 2.0 — 下载 */
import { nativeDownload } from './native'
import type { LibraryIndex } from './types'

/** 139 接口用 "父目录 caID/文件 coID" 来定位文件；内置索引的目录 id 是第二个字段。 */
export function fileDownloadPath(index: LibraryIndex, fileIdx: number): string {
  const f = index.files[fileIdx]
  const dir = index.dirs[f[1]]
  return dir && dir[1] !== 'root' ? dir[1] + '/' + f[4] : f[4]
}

export async function startDownload(index: LibraryIndex, fileIdx: number, linkId: string): Promise<void> {
  const f = index.files[fileIdx]
  if (!f) throw new Error('文件不存在')
  if (!linkId) throw new Error('音源库缺少分享 linkId，请重新添加该库')
  await nativeDownload(fileDownloadPath(index, fileIdx), f[0], linkId)
}
