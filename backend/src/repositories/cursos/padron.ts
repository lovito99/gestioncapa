/** Vigencia de la proyección oficial del CPPP, con alias r para su registro de control. */
export const padronVigente = `r.id=1 and r."validadoEn"<=statement_timestamp()
  and r."vigenteHasta">statement_timestamp() and exists(select 1 from "padronCppp")`;
