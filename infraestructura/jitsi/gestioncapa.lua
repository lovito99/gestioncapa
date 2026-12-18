-- HU-64. El componente de eventos ya tiene la URL y la autorización del backend.
local util = module:require "util"
local async = require "util.async"
local http = require "net.http"
local json = require "util.json"
local jid = require "util.jid"
local uuid = require "util.uuid"
local st = require "util.stanza"
local eventos = module:context((module.host:gsub("^conference%.", "eventos.")))
local api = eventos:get_option_string("api_prefix")
local cabeceras = eventos:get_option("api_headers")

local function consultar(datos)
    if not api or not cabeceras or not cabeceras.Authorization then return end
    local esperar, continuar = async.waiter()
    local terminado, respuesta = false, nil
    local peticion = http.request(api .. "/events/acceso", {
        method = "POST",
        headers = { Authorization = cabeceras.Authorization, ["Content-Type"] = "application/json" },
        body = json.encode(datos)
    }, function(cuerpo, estado)
        if terminado then return end
        terminado = true
        if estado == 200 then respuesta = json.decode(cuerpo) end
        continuar()
    end)
    module:add_timer(5, function()
        if terminado then return end
        terminado = true
        if peticion then http.destroy_request(peticion) end
        continuar()
    end)
    esperar()
    if type(respuesta) == "table" then return respuesta.espera end
end

-- Después de token_verification (99) y antes de token_lobby_ondemand (-3).
module:hook("muc-occupant-pre-join", function(evento)
    local sala, sesion = evento.room, evento.origin
    if util.is_healthcheck_room(sala.jid) or util.is_admin(evento.stanza.attr.from) then return end
    local persona = sesion.jitsi_meet_context_user
    local espera
    if sesion.auth_token and persona and persona.id then
        -- La admisión desde la espera repite el ingreso con la misma sesión XMPP.
        sesion.conexionGestionCapa = sesion.conexionGestionCapa or uuid.generate()
        espera = consultar({ sala = jid.node(sala.jid), id = persona.id, conexion = sesion.conexionGestionCapa })
    end
    if type(espera) ~= "boolean" or sesion.destroyed then
        sesion.send(st.error_reply(evento.stanza, "auth", "forbidden"))
        return true
    end
    persona.lobby = espera

    -- Una conexión nueva sustituye a la anterior incluso si estaba esperando.
    sala.conexionesGestionCapa = sala.conexionesGestionCapa or setmetatable({}, { __mode = "v" })
    local anterior = sala.conexionesGestionCapa[persona.id]
    sala.conexionesGestionCapa[persona.id] = sesion
    if anterior and anterior ~= sesion and not anterior.destroyed then
        local ocupante = sala:get_occupant_by_real_jid(anterior.full_jid)
        if ocupante then sala:set_role(true, ocupante.nick, nil, "Otra conexión de tu cuenta") end
        anterior:close({ condition = "conflict" })
    end
end, 90)
