import type { RegistrationExtraField } from '../../backend/src/registration-fields';
export default function RegistrationCustomFields({ fields, values = {} }: { fields: RegistrationExtraField[]; values?: Record<string,string|number|boolean> }) {
  if (!fields.length) return null;
  return <section className="custom-registration-fields"><h2 className="form-section">Additional information</h2><div className="form-grid">{fields.map(field => {
    if (field.type === 'info') return <div className="registration-information-block full" key={field.id}><h3>{field.label}</h3><p>{field.content}</p></div>;
    if (field.type === 'checkbox') return <label className="check-field full" key={field.id}><input type="checkbox" defaultChecked={values[field.id] === true} name={'custom_' + field.id} required={field.required} />{field.label}{field.required ? ' *' : ''}</label>;
    return <label className={'field' + (field.type === 'textarea' ? ' full' : '')} key={field.id}>{field.label}{field.required ? ' *' : ''}{field.type === 'textarea' ? <textarea defaultValue={String(values[field.id] ?? '')} rows={3} maxLength={2000} name={'custom_' + field.id} required={field.required} /> : field.type === 'select' ? <select defaultValue={String(values[field.id] ?? '')} name={'custom_' + field.id} required={field.required}><option value="">Choose an option</option>{field.options.map((option, i) => <option value={option} key={i}>{option}</option>)}</select> : <input defaultValue={String(values[field.id] ?? '')} type={field.type} name={'custom_' + field.id} required={field.required} maxLength={500} step={field.type === 'number' ? 'any' : undefined} />}</label>;
  })}</div></section>;
}
