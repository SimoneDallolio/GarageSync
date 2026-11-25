import { useState } from "react";

import { authApi } from "../services/api";

// Componente per visualizzare l'icona dell'occhio, che indica se la password è visibile o nascosta.
function EyeIcon({ visible }) {
  return visible ? "◉" : "○";
}

//componente riutilizzabile per creare i campi di testo
function InputField({ label, type = "text", value, onChange, placeholder, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      <div className="relative">
        <input
          className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 pr-11 text-sm outline-none transition placeholder:text-slate-400 focus:border-garage-accent focus:ring-2 focus:ring-garage-accent/15"
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          required
        />
        {children}
      </div>
    </label>
  );
}

export default function Auth({ onAuthenticated }) {

  //USESTATE = quando un dato cambia e vogliamo che l'interfaccia si aggiorni da sola a schermo

  const [mode, setMode] = useState("login");                                    // "login" oppure "register"
  const [form, setForm] = useState({ fullName: "", email: "", password: "" });  // Dati scritti nei campi
  const [showPassword, setShowPassword] = useState(false);                      // true/false per mostrare la password
  const [error, setError] = useState("");                                       // Eventuale messaggio di errore in rosso
  const [message, setMessage] = useState("");                                   // Messaggio di successo in blu
  const [loading, setLoading] = useState(false);                                // true/false mentre aspetta il backend

  const isRegister = mode === "register";

  //cambia modalita, resetta errori e messaggi
  const changeMode = (nextMode) => {
    setMode(nextMode);
    setError("");
    setMessage("");
  };

  //funzione curried (funzione che restituisce un'altra funzione)
  const updateField = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const getApiError = (apiError) => {
    const detail = apiError.response?.data?.detail;
    if (typeof detail === "string") return detail;
    return "Non è stato possibile completare la richiesta. Riprova.";
  };

  //funzione che scatta all'invio del form
  const handleSubmit = async (event) => {
    event.preventDefault(); //evita di ricaricare in automatico la pagina quando si preme invio sul form
    setError("");
    setMessage("");
    setLoading(true); //disabilita il pulsante e mostra "Attendi..." mentre aspetta la risposta del backend

    try {
      if (isRegister) { //se in schemata registrazione 
        await authApi.register({ full_name: form.fullName, email: form.email, password: form.password }); 
        setForm((current) => ({ ...current, password: "" })); //svuota il campo password dopo la registrazione
        setMode("login");
        setMessage("Registrazione completata. Ora puoi accedere.");
      } else { //se in schemata login
        await authApi.login({ email: form.email, password: form.password });
        const { data: user } = await authApi.currentUser(); //chiede al backend i dati dell'utente loggato
        onAuthenticated(user);                              //passa user al genitore tramite la prop onAuthenticated
      }
    } catch (apiError) {
      setError(getApiError(apiError)); //mostra eventuali errori nel box rosso sopra il form
    } finally {
      setLoading(false);
    }
  };

  //layout grafico della pagina di autenticazione, con due schede (login e registrazione) e un form per inserire i dati. 
  // Mostra messaggi di errore o successo in base alle azioni dell'utente.
  return (
  <main className="grid min-h-screen place-items-center bg-[#F2F2F2] p-4 sm:p-6">
    {/* Contenitore principale della Card: usa un layout a griglia con altezza minima fissa (620px) per evitare ridimensionamenti */}
    <section className="grid min-h-[620px] w-full max-w-md overflow-hidden rounded-[20px] border border-[#E2E5E7] bg-white shadow-auth sm:max-w-lg md:max-w-4xl md:grid-cols-[0.9fr_1.1fr]">
      
      {/* Colonna Sinistra (Sidebar): sfumatura di sfondo scura che ospita l'immagine del logo centrata */}
      <aside className="flex h-48 items-center justify-center bg-garage-primary p-6 md:h-auto md:min-h-full md:p-8">
        <img className="h-32 max-w-full object-contain sm:h-36 md:h-auto md:w-52" src="/logo.png" alt="GarageSync" />
      </aside>

      {/* Colonna Destra: contiene la scheda d'interazione e i moduli di input */}
      <div className="flex items-center p-6 sm:p-10 md:p-12">
        <div className="w-full">
          
          {/* Selettore Tab: permette all'utente di alternare tra la modalità 'Accedi' e 'Registrati' */}
          <div className="mb-8 flex rounded-lg bg-slate-100 p-1" role="tablist" aria-label="Autenticazione">
            {/* Pulsante Tab Accedi */}
            <button
              className={`flex-1 rounded-md py-2.5 text-sm font-semibold transition ${!isRegister ? "bg-white text-garage-primary shadow-sm" : "text-slate-500 hover:text-garage-primary"}`}
              onClick={() => changeMode("login")}
              type="button"
            >
              Accedi
            </button>
            {/* Pulsante Tab Registrati */}
            <button
              className={`flex-1 rounded-md py-2.5 text-sm font-semibold transition ${isRegister ? "bg-garage-accent text-white shadow-sm" : "text-slate-500 hover:text-garage-primary"}`}
              onClick={() => changeMode("register")}
              type="button"
            >
              Registrati
            </button>
          </div>

          {/* Intestazione Dinamica: aggiorna titolo e sottotitolo in base alla scheda attiva */}
          <div className="mb-7">
            <h1 className="text-2xl font-bold tracking-tight text-garage-primary">
              {isRegister ? "Crea il tuo account" : "Bentornato"}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {isRegister ? "Inserisci i dati per iniziare." : "Accedi per gestire i tuoi veicoli."}
            </p>
          </div>

          {/* Notifica di Errore: appare solo se la variabile 'error' contiene un messaggio dall'API */}
          {error && (
            <p className="mb-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
              {error}
            </p>
          )}

          {/* Notifica di Messaggio Positivo: appare ad esempio dopo l'avvenuta registrazione */}
          {message && (
            <p className="mb-5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2.5 text-sm text-garage-accent">
              {message}
            </p>
          )}

          {/* Form di Invio Dati: intercetta l'evento submit richiamando la funzione 'handleSubmit' */}
          <form className="space-y-5" onSubmit={handleSubmit}>
            
            {/* Campo Nome Completo: mostrato ESCLUSIVAMENTE se ci si trova nella scheda Registrazione */}
            {isRegister && (
              <InputField
                label="Nome completo"
                value={form.fullName}
                onChange={updateField("fullName")}
                placeholder="Mario Rossi"
              />
            )}

            {/* Campo Email: sempre visibile sia in Login che in Registrazione */}
            <InputField
              label="Email"
              type="email"
              value={form.email}
              onChange={updateField("email")}
              placeholder="nome@esempio.it"
            />

            {/* Campo Password: gestisce l'occultamento/visibilità tramite lo stato 'showPassword' */}
            <InputField
              label="Password"
              type={showPassword ? "text" : "password"}
              value={form.password}
              onChange={updateField("password")}
              placeholder="••••••••"
            >
              {/* Pulsante Posizionato dentro l'input per alternare la visibilità del testo della password */}
              <button
                className="absolute inset-y-0 right-0 w-11 text-lg text-slate-400 hover:text-garage-accent"
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Nascondi password" : "Mostra password"}
              >
                <EyeIcon visible={showPassword} />
              </button>
            </InputField>

            {/* Pulsante Principale d'Azione (CTA): disabilitato durante l'attesa di risposta del backend */}
            <button
              className="flex h-11 w-full items-center justify-center rounded-lg bg-garage-primary text-sm font-bold text-white shadow-sm transition hover:bg-garage-primaryHover focus:outline-none focus:ring-2 focus:ring-garage-primary focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
              disabled={loading}
              type="submit"
            >
              {loading ? "Attendi…" : isRegister ? "Crea account" : "Accedi"}
            </button>
          </form>

        </div>
      </div>
    </section>
  </main>
  );
}
