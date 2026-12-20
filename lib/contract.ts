export type Analysis = {
  status: 'identified' | 'uncertain' | 'not_sky' | 'blurry' | 'clear' | 'contrail'
  name?: string
  alternatives: string[]
  message: string
  mode: 'local' | 'demo' | 'roboflow'
}
