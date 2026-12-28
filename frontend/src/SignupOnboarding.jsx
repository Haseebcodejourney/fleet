import { useState } from 'react'

const LABELS = {
  en: {
    first: 'First name', last: 'Surname', fleet: 'Fleet size',
    fleetPlaceholder: 'Select fleet size', vehicles: 'vehicles',
    fleetNote: 'Fleet size is used for onboarding and is not saved.',
    passwordHint: 'At least 12 characters with uppercase, lowercase, a number and a symbol.',
    creating: 'Creating workspace...',
  },
  fr: {
    first: 'Prenom', last: 'Nom', fleet: 'Taille de la flotte',
    fleetPlaceholder: 'Choisissez la taille', vehicles: 'vehicules',
    fleetNote: "La taille de la flotte est utilisee pour l'inscription et n'est pas enregistree.",
    passwordHint: 'Au moins 12 caracteres avec majuscule, minuscule, chiffre et symbole.',
    creating: "Creation de l'espace...",
  },
  es: {
    first: 'Nombre', last: 'Apellido', fleet: 'Tamano de la flota',
    fleetPlaceholder: 'Seleccione el tamano', vehicles: 'vehiculos',
    fleetNote: 'El tamano de la flota se usa para el registro y no se guarda.',
    passwordHint: 'Al menos 12 caracteres con mayuscula, minuscula, numero y simbolo.',
    creating: 'Creando espacio...',
  },
}

const FLEET_GROUPS = ['0', '1-5', '6-20', '21-50', '51-100', '101+']

export default function SignupOnboarding({ language, copy, registerForm, setRegisterForm, handleRegister, authLoading }) {
  const [fleetSize, setFleetSize] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const labels = LABELS[language] ?? LABELS.en

  function submit(event) {
    handleRegister(event, { full_name: `${firstName.trim()} ${lastName.trim()}` })
  }

  return (
    <form className="signup-form" onSubmit={submit}>
      <div className="signup-grid">
        <div className="auth-field">
          <label htmlFor="signup-first-name">{labels.first} *</label>
          <input id="signup-first-name" required pattern=".*\S.*" autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
        </div>
        <div className="auth-field">
          <label htmlFor="signup-last-name">{labels.last} *</label>
          <input id="signup-last-name" required pattern=".*\S.*" autoComplete="family-name" value={lastName} onChange={(e) => setLastName(e.target.value)} />
        </div>
        <div className="auth-field signup-full">
          <label htmlFor="signup-email">{copy.workEmail} *</label>
          <input id="signup-email" required type="email" autoComplete="email" placeholder={copy.emailPlaceholder} value={registerForm.email} onChange={(e) => setRegisterForm((f) => ({ ...f, email: e.target.value }))} />
        </div>
        <div className="auth-field">
          <label htmlFor="account-type">{copy.workspaceType} *</label>
          <select id="account-type" value={registerForm.account_type} onChange={(e) => setRegisterForm((f) => ({ ...f, account_type: e.target.value }))}>
            <option value="individual">{copy.independentOperator}</option>
            <option value="company">{copy.fleetCompany}</option>
          </select>
        </div>
        <div className="auth-field">
          <label htmlFor="fleet-size">{labels.fleet} *</label>
          <select id="fleet-size" required aria-describedby="fleet-size-note" value={fleetSize} onChange={(e) => setFleetSize(e.target.value)}>
            <option value="">{labels.fleetPlaceholder}</option>
            {FLEET_GROUPS.map((group) => <option key={group} value={group}>{group} {labels.vehicles}</option>)}
          </select>
        </div>
        <div className="auth-field signup-full">
          <label htmlFor="company-name">{copy.companyName} {registerForm.account_type === 'company' ? '*' : copy.optional}</label>
          <input id="company-name" required={registerForm.account_type === 'company'} pattern=".*\S.*" autoComplete="organization" placeholder={copy.companyPlaceholder} value={registerForm.company_name} onChange={(e) => setRegisterForm((f) => ({ ...f, company_name: e.target.value }))} />
        </div>
        <div className="auth-field signup-full">
          <label htmlFor="signup-password">{copy.createPassword} *</label>
          <div className="auth-password">
            <input id="signup-password" required type={passwordVisible ? 'text' : 'password'} autoComplete="new-password" minLength={12} pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).{12,}" aria-describedby="signup-password-hint" placeholder={copy.newPasswordPlaceholder} value={registerForm.password} onChange={(e) => setRegisterForm((f) => ({ ...f, password: e.target.value }))} />
            <button type="button" onClick={() => setPasswordVisible((visible) => !visible)} aria-label={passwordVisible ? 'Hide password' : 'Show password'} aria-pressed={passwordVisible}>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2.5 12s3.5-5 9.5-5 9.5 5 9.5 5-3.5 5-9.5 5-9.5-5-9.5-5Z" />
                <circle cx="12" cy="12" r="2.5" />
                {passwordVisible && <path d="m4 4 16 16" />}
              </svg>
            </button>
          </div>
          <p id="signup-password-hint" className="auth-hint">{labels.passwordHint}</p>
        </div>
      </div>
      <p id="fleet-size-note" className="auth-hint">{labels.fleetNote}</p>
      <button type="submit" className="auth-primary" disabled={authLoading}>{authLoading ? labels.creating : copy.createWorkspace}</button>
    </form>
  )
}
