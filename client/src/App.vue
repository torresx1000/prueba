<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";

type User = {
  id: string;
  dni: string;
  email: string;
  firstName: string;
  lastName: string;
  role: "user" | "admin";
};

type Ticket = {
  id: string;
  code: string;
  eventName: string;
  purchasedAt: string;
  paidPrice: number;
  buyer: {
    dni: string;
    firstName: string;
    lastName: string;
    email: string;
  };
};

type EventInfo = {
  eventName: string;
  eventDate: string;
  capacity: number;
  soldCount: number;
  availableTickets: number;
  currentPrice: number;
  basePrice: number;
  increment: number;
};

type PageResult<T> = {
  items: T[];
  page: number;
  limit: number;
  total: number;
};

const token = ref(localStorage.getItem("ticket_token") ?? "");
const user = ref<User | null>(null);
const path = ref(window.location.pathname);
const loading = ref(false);
const message = ref("");
const error = ref("");
const eventInfo = ref<EventInfo | null>(null);
const tickets = ref<PageResult<Ticket> | null>(null);
const selectedTicket = ref<Ticket | null>(null);
const adminStats = ref<{
  ticketsSold: number;
  revenue: number;
  availableTickets: number;
  config: {
    eventName: string;
    eventDate: string;
    capacity: number;
    basePrice: number;
    increment: number;
  };
} | null>(null);
const sales = ref<PageResult<Ticket> | null>(null);
const users = ref<PageResult<User> | null>(null);
const ticketPage = ref(1);
const salesPage = ref(1);
const userPage = ref(1);
const authMode = ref<"login" | "register">("login");

const loginForm = reactive({ email: "", password: "" });
const registerForm = reactive({ dni: "", email: "", firstName: "", lastName: "", password: "" });
const searchForm = reactive({ q: "" });
const configForm = reactive({
  eventName: "",
  eventDate: "",
  capacity: 100,
  basePrice: 50,
  increment: 2.5,
});

const isAdmin = computed(() => user.value?.role === "admin");
const ticketIdFromPath = computed(() => path.value.match(/^\/ticket\/([^/]+)$/)?.[1] ?? "");

function money(value: number) {
  return new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(value);
}

function dateTime(value: string) {
  return new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function clearNotices() {
  message.value = "";
  error.value = "";
}

function go(nextPath: string) {
  window.history.pushState({}, "", nextPath);
  path.value = nextPath;
}

async function api<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");
  if (token.value) headers.set("Authorization", `Bearer ${token.value}`);
  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "Solicitud fallida");
  return data as T;
}

async function loadEvent() {
  eventInfo.value = await api<EventInfo>("/api/public/event");
}

async function loadMe() {
  if (!token.value) return;
  try {
    const data = await api<{ user: User }>("/api/auth/me");
    user.value = data.user;
  } catch {
    logout(false);
  }
}

function logout(redirect = true) {
  token.value = "";
  user.value = null;
  localStorage.removeItem("ticket_token");
  if (redirect) go("/");
}

async function submitLogin() {
  clearNotices();
  loading.value = true;
  try {
    const data = await api<{ token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(loginForm),
    });
    token.value = data.token;
    user.value = data.user;
    localStorage.setItem("ticket_token", data.token);
    go("/tickets");
  } catch (err) {
    error.value = err instanceof Error ? err.message : "No se pudo iniciar sesion";
  } finally {
    loading.value = false;
  }
}

async function submitRegister() {
  clearNotices();
  loading.value = true;
  try {
    const data = await api<{ token: string; user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(registerForm),
    });
    token.value = data.token;
    user.value = data.user;
    localStorage.setItem("ticket_token", data.token);
    go("/tickets");
  } catch (err) {
    error.value = err instanceof Error ? err.message : "No se pudo registrar";
  } finally {
    loading.value = false;
  }
}

async function buyTicket() {
  clearNotices();
  if (!user.value) {
    go("/login");
    return;
  }
  loading.value = true;
  try {
    const data = await api<{ ticket: Ticket }>("/api/tickets", { method: "POST", body: "{}" });
    message.value = `Compra confirmada: ${data.ticket.code}`;
    await loadEvent();
    go(`/ticket/${data.ticket.id}`);
  } catch (err) {
    error.value = err instanceof Error ? err.message : "No se pudo comprar";
  } finally {
    loading.value = false;
  }
}

async function loadTickets(page = ticketPage.value) {
  ticketPage.value = page;
  tickets.value = await api<PageResult<Ticket>>(`/api/tickets?page=${page}&limit=8`);
}

async function loadTicketDetail() {
  selectedTicket.value = null;
  const id = ticketIdFromPath.value;
  if (!id) return;
  selectedTicket.value = (await api<{ ticket: Ticket }>(`/api/tickets/${id}`)).ticket;
}

async function loadAdmin() {
  adminStats.value = await api<typeof adminStats.value>("/api/admin/stats");
  if (adminStats.value) {
    configForm.eventName = adminStats.value.config.eventName;
    configForm.eventDate = adminStats.value.config.eventDate.slice(0, 16);
    configForm.capacity = adminStats.value.config.capacity;
    configForm.basePrice = adminStats.value.config.basePrice;
    configForm.increment = adminStats.value.config.increment;
  }
  await Promise.all([loadSales(salesPage.value), searchUsers(userPage.value)]);
}

async function loadSales(page = salesPage.value) {
  salesPage.value = page;
  sales.value = await api<PageResult<Ticket>>(`/api/admin/sales?page=${page}&limit=8`);
}

async function searchUsers(page = 1) {
  userPage.value = page;
  const q = encodeURIComponent(searchForm.q);
  users.value = await api<PageResult<User>>(`/api/users/search?q=${q}&page=${page}&limit=8`);
}

async function saveConfig() {
  clearNotices();
  loading.value = true;
  try {
    await api("/api/admin/config", {
      method: "PUT",
      body: JSON.stringify({
        ...configForm,
        eventDate: new Date(configForm.eventDate).toISOString(),
      }),
    });
    message.value = "Configuracion guardada";
    await Promise.all([loadAdmin(), loadEvent()]);
  } catch (err) {
    error.value = err instanceof Error ? err.message : "No se pudo guardar";
  } finally {
    loading.value = false;
  }
}

async function guardedLoad() {
  clearNotices();
  if (!eventInfo.value) await loadEvent();
  if (token.value && !user.value) await loadMe();

  if ((path.value === "/tickets" || path.value.startsWith("/ticket/") || path.value === "/admin") && !user.value) {
    go("/login");
    return;
  }
  if (path.value === "/admin" && !isAdmin.value) {
    error.value = "No autorizado";
    go("/");
    return;
  }

  try {
    if (path.value === "/tickets") await loadTickets();
    if (path.value.startsWith("/ticket/")) await loadTicketDetail();
    if (path.value === "/admin") await loadAdmin();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "No se pudo cargar la vista";
  }
}

watch(path, guardedLoad);

onMounted(async () => {
  window.addEventListener("popstate", () => {
    path.value = window.location.pathname;
  });
  await guardedLoad();
});
</script>

<template>
  <main class="min-h-svh bg-zinc-50 text-zinc-950">
    <header class="border-b border-zinc-200 bg-white">
      <nav class="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-4">
        <button class="text-left text-lg font-bold" @click="go('/')">Tickets</button>
        <button class="nav-link" @click="go('/tickets')" v-if="user">Mis tickets</button>
        <button class="nav-link" @click="go('/admin')" v-if="isAdmin">Admin</button>
        <div class="ml-auto flex items-center gap-3">
          <span v-if="user" class="text-sm text-zinc-600">{{ user.firstName }} · {{ user.role }}</span>
          <button v-if="user" class="btn secondary" @click="logout()">Salir</button>
          <button v-else class="btn secondary" @click="go('/login')">Ingresar</button>
        </div>
      </nav>
    </header>

    <section class="mx-auto max-w-6xl px-4 py-6">
      <p v-if="message" class="notice success">{{ message }}</p>
      <p v-if="error" class="notice error">{{ error }}</p>

      <section v-if="path === '/'" class="grid gap-6 md:grid-cols-[1.2fr_0.8fr] md:items-start">
        <div class="space-y-5">
          <p class="text-sm font-semibold uppercase tracking-wide text-emerald-700">Venta oficial</p>
          <h1 class="max-w-2xl text-4xl font-black leading-tight md:text-6xl">
            {{ eventInfo?.eventName ?? "Evento Principal" }}
          </h1>
          <p class="max-w-2xl text-lg text-zinc-600">
            Compra tu entrada con precio dinamico. El precio mostrado aqui es exactamente el que se cobra al confirmar.
          </p>
          <div class="grid gap-3 sm:grid-cols-3">
            <div class="metric">
              <span>Disponibles</span>
              <strong>{{ eventInfo?.availableTickets ?? "-" }}</strong>
            </div>
            <div class="metric">
              <span>Vendidos</span>
              <strong>{{ eventInfo?.soldCount ?? "-" }}</strong>
            </div>
            <div class="metric">
              <span>Precio actual</span>
              <strong>{{ money(eventInfo?.currentPrice ?? 0) }}</strong>
            </div>
          </div>
          <button class="btn primary" :disabled="loading || eventInfo?.availableTickets === 0" @click="buyTicket">
            Comprar ticket
          </button>
        </div>
        <aside class="panel">
          <h2>Detalle del evento</h2>
          <dl class="info-list">
            <div><dt>Fecha</dt><dd>{{ eventInfo ? dateTime(eventInfo.eventDate) : "-" }}</dd></div>
            <div><dt>Aforo</dt><dd>{{ eventInfo?.capacity ?? "-" }}</dd></div>
            <div><dt>Precio base</dt><dd>{{ money(eventInfo?.basePrice ?? 0) }}</dd></div>
            <div><dt>Incremento</dt><dd>{{ money(eventInfo?.increment ?? 0) }} por ticket vendido</dd></div>
          </dl>
        </aside>
      </section>

      <section v-else-if="path === '/login'" class="mx-auto max-w-md panel">
        <div class="tabs">
          <button :class="{ active: authMode === 'login' }" @click="authMode = 'login'">Login</button>
          <button :class="{ active: authMode === 'register' }" @click="authMode = 'register'">Registro</button>
        </div>
        <form v-if="authMode === 'login'" class="form" @submit.prevent="submitLogin">
          <label>Correo<input v-model="loginForm.email" type="email" required /></label>
          <label>Contrasena<input v-model="loginForm.password" type="password" required /></label>
          <button class="btn primary" :disabled="loading">Iniciar sesion</button>
        </form>
        <form v-else class="form" @submit.prevent="submitRegister">
          <label>DNI<input v-model="registerForm.dni" required /></label>
          <label>Correo<input v-model="registerForm.email" type="email" required /></label>
          <label>Nombre<input v-model="registerForm.firstName" required /></label>
          <label>Apellido<input v-model="registerForm.lastName" required /></label>
          <label>Contrasena<input v-model="registerForm.password" type="password" minlength="6" required /></label>
          <button class="btn primary" :disabled="loading">Crear cuenta</button>
        </form>
      </section>

      <section v-else-if="path === '/tickets'" class="space-y-4">
        <div class="section-head">
          <h1>Mis tickets</h1>
          <button class="btn primary" :disabled="loading" @click="buyTicket">Comprar otro</button>
        </div>
        <div class="grid gap-3 md:grid-cols-2" v-if="tickets?.items.length">
          <article v-for="ticket in tickets.items" :key="ticket.id" class="ticket-card" @click="go(`/ticket/${ticket.id}`)">
            <strong>{{ ticket.code }}</strong>
            <span>{{ ticket.eventName }}</span>
            <span>{{ dateTime(ticket.purchasedAt) }}</span>
            <b>{{ money(ticket.paidPrice) }}</b>
          </article>
        </div>
        <p v-else class="empty">Todavia no tienes tickets.</p>
        <div class="pager" v-if="tickets && tickets.total > tickets.limit">
          <button class="btn secondary" :disabled="tickets.page === 1" @click="loadTickets(tickets.page - 1)">Anterior</button>
          <span>Pagina {{ tickets.page }} de {{ Math.ceil(tickets.total / tickets.limit) }}</span>
          <button class="btn secondary" :disabled="tickets.page * tickets.limit >= tickets.total" @click="loadTickets(tickets.page + 1)">Siguiente</button>
        </div>
      </section>

      <section v-else-if="path.startsWith('/ticket/')" class="mx-auto max-w-2xl panel">
        <template v-if="selectedTicket">
          <p class="text-sm font-semibold uppercase text-emerald-700">Ticket confirmado</p>
          <h1 class="break-all text-3xl font-black">{{ selectedTicket.code }}</h1>
          <dl class="info-list mt-5">
            <div><dt>Evento</dt><dd>{{ selectedTicket.eventName }}</dd></div>
            <div><dt>Compra</dt><dd>{{ dateTime(selectedTicket.purchasedAt) }}</dd></div>
            <div><dt>Precio pagado</dt><dd>{{ money(selectedTicket.paidPrice) }}</dd></div>
            <div><dt>Comprador</dt><dd>{{ selectedTicket.buyer.firstName }} {{ selectedTicket.buyer.lastName }}</dd></div>
            <div><dt>DNI</dt><dd>{{ selectedTicket.buyer.dni }}</dd></div>
          </dl>
        </template>
      </section>

      <section v-else-if="path === '/admin'" class="space-y-6">
        <div class="section-head">
          <h1>Administracion</h1>
          <button class="btn secondary" @click="loadAdmin">Actualizar</button>
        </div>
        <div class="grid gap-3 md:grid-cols-3">
          <div class="metric"><span>Vendidos</span><strong>{{ adminStats?.ticketsSold ?? 0 }}</strong></div>
          <div class="metric"><span>Ganancias</span><strong>{{ money(adminStats?.revenue ?? 0) }}</strong></div>
          <div class="metric"><span>Disponibles</span><strong>{{ adminStats?.availableTickets ?? 0 }}</strong></div>
        </div>
        <form class="panel form grid gap-3 md:grid-cols-5" @submit.prevent="saveConfig">
          <label>Evento<input v-model="configForm.eventName" required /></label>
          <label>Fecha<input v-model="configForm.eventDate" type="datetime-local" required /></label>
          <label>Aforo<input v-model.number="configForm.capacity" type="number" min="0" required /></label>
          <label>Precio base<input v-model.number="configForm.basePrice" type="number" min="0" step="0.01" required /></label>
          <label>Incremento<input v-model.number="configForm.increment" type="number" min="0" step="0.01" required /></label>
          <button class="btn primary md:col-span-5" :disabled="loading">Guardar configuracion</button>
        </form>
        <div class="panel">
          <h2>Ventas</h2>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Comprador</th><th>Ticket</th><th>Precio</th><th>Hora</th></tr></thead>
              <tbody>
                <tr v-for="sale in sales?.items ?? []" :key="sale.id">
                  <td>{{ sale.buyer.firstName }} {{ sale.buyer.lastName }}</td>
                  <td>{{ sale.code }}</td>
                  <td>{{ money(sale.paidPrice) }}</td>
                  <td>{{ dateTime(sale.purchasedAt) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="pager" v-if="sales && sales.total > sales.limit">
            <button class="btn secondary" :disabled="sales.page === 1" @click="loadSales(sales.page - 1)">Anterior</button>
            <span>Pagina {{ sales.page }}</span>
            <button class="btn secondary" :disabled="sales.page * sales.limit >= sales.total" @click="loadSales(sales.page + 1)">Siguiente</button>
          </div>
        </div>
        <div class="panel">
          <h2>Usuarios</h2>
          <form class="search-row" @submit.prevent="searchUsers(1)">
            <input v-model="searchForm.q" placeholder="Buscar por nombre o DNI" />
            <button class="btn secondary">Buscar</button>
          </form>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Nombre</th><th>DNI</th><th>Correo</th><th>Rol</th></tr></thead>
              <tbody>
                <tr v-for="item in users?.items ?? []" :key="item.id">
                  <td>{{ item.firstName }} {{ item.lastName }}</td>
                  <td>{{ item.dni }}</td>
                  <td>{{ item.email }}</td>
                  <td>{{ item.role }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="pager" v-if="users && users.total > users.limit">
            <button class="btn secondary" :disabled="users.page === 1" @click="searchUsers(users.page - 1)">Anterior</button>
            <span>Pagina {{ users.page }}</span>
            <button class="btn secondary" :disabled="users.page * users.limit >= users.total" @click="searchUsers(users.page + 1)">Siguiente</button>
          </div>
        </div>
      </section>
    </section>
  </main>
</template>
