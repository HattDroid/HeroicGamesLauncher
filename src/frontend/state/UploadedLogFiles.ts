import { create } from 'zustand'

import type { UploadedLogData } from 'common/types'

const useUploadedLogFiles = create<Record<string, UploadedLogData>>()(
  () => ({})
)

window.api
  .getUploadedLogFiles()
  .then((logFiles) => useUploadedLogFiles.setState(logFiles))

window.api.logFileUploadedSlot((e, url, data) =>
  useUploadedLogFiles.setState({ [url]: data })
)

export default useUploadedLogFiles
