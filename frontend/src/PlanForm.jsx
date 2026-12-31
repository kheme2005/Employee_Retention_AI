import { useState, useEffect } from 'react'
import { useWork, post, useTask, label } from './work'
import { Modal, PersonSelect, ErrorText, Loading } from './Kit'
import { usePlanRequest } from './usePlanRequest'
import { api } from './api'
function Draft({ person, edit, close }) {
  const { signed, refresh } = useWork(),
    t = useTask(),
    request = usePlanRequest()
  const [actions, set] = useState(edit?.action_items),
    [error, fail] = useState(''),
    [attempt, retry] = useState(0)
  useEffect(() => {
    if (edit) return
    const controller = new AbortController()
    api('/api/insights/manual', {
      method: 'POST',
      body: JSON.stringify({ employee_data: person.employee_data }),
      signal: controller.signal,
    })
      .then((d) => set(d.retention_recommendations))
      .catch((e) => {
        if (!controller.signal.aborted) fail(e.message)
      })
    return () => controller.abort()
  }, [person, edit, attempt])
  function submit(e) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const details = {
      priority: f.get('priority'),
      notes: f.get('notes'),
      assignee: f.get('assignee'),
      target_date: f.get('target') || null,
      follow_up: f.get('follow') || null,
    }
    t.run(async () => {
      if (edit) await post('/api/retention-plans/' + edit.id, details, 'PATCH')
      else {
        const dataset = !signed && person.number
        const identity = dataset
          ? { employee_number: Number(person.number) }
          : { employee_data: person.employee_data, person_id: person.id }
        await api('/api/retention-plans' + (dataset ? '' : '/manual'), {
          method: 'POST',
          body: request.bodyFor({ ...details, ...identity, action_items: f.getAll('action') }),
        })
      }
      await refresh(edit ? 'Plan updated' : 'Plan created')
      close()
    })
  }
  return (
    <form className="stack" onSubmit={submit}>
      <strong>{edit ? 'Plan #' + edit.id : label(person)}</strong>
      <div className="grid duo">
        <label>
          Priority
          <select name="priority" defaultValue={edit?.priority || 'Medium'}>
            <option>Low</option>
            <option>Medium</option>
            <option>High</option>
          </select>
        </label>
        <label>
          Assigned person
          <input name="assignee" defaultValue={edit?.assignee} maxLength={120} />
        </label>
        <label>
          Target completion
          <input name="target" type="date" defaultValue={edit?.target_date} />
        </label>
        <label>
          Follow-up date
          <input name="follow" type="date" defaultValue={edit?.follow_up} />
        </label>
      </div>
      {!edit && (
        <>
          <b>Suggested actions</b>
          <ErrorText
            error={error}
            retry={() => {
              fail('')
              retry(attempt + 1)
            }}
          />
          {!actions && !error && <Loading />}
          {actions?.map((r) => (
            <label key={r.recommended_action} className="inline">
              <input name="action" value={r.recommended_action} type="checkbox" defaultChecked />
              {r.recommended_action}
            </label>
          ))}
          {actions?.length === 0 && <small>You can record a conversation in HR notes.</small>}
        </>
      )}
      <label>
        HR notes
        <textarea rows="4" name="notes" maxLength={4000} defaultValue={edit?.notes} />
      </label>
      <ErrorText error={t.error} />
      <button className="primary" disabled={t.busy || !actions}>
        {edit ? 'Save changes' : 'Create plan'}
      </button>
    </form>
  )
}
export default function PlanForm({ initial }) {
  const { create, go } = useWork(),
    [person, choose] = useState(initial.employee_data ? initial : null)
  const close = () => create(null)
  return (
    <Modal drawer title={initial.edit ? 'Edit retention plan' : 'New retention plan'} close={close}>
      {!initial.edit && (
        <>
          <PersonSelect value={person} set={choose} />
          <button className="link" onClick={() => go('Predictions')}>
            Start with manual inputs
          </button>
        </>
      )}
      {(person || initial.edit) && (
        <Draft key={person?.id || 'manual'} person={person} edit={initial.edit} close={close} />
      )}
    </Modal>
  )
}
