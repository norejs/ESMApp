import type { ReactElement } from 'react'
import type { MountPlan } from '@norejs/esmapp-contract'
import type { RequestTransport } from './client.js'
export function FragmentMount(props: { plan: MountPlan; base: string; transport?: RequestTransport }): ReactElement
