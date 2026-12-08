package tui

import (
	"context"
	"errors"
	"fmt"
	"image"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/charmbracelet/bubbles/key"
	"github.com/charmbracelet/bubbles/progress"
	"github.com/charmbracelet/bubbles/spinner"
	"github.com/charmbracelet/bubbles/textinput"
	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"
	"github.com/charmbracelet/x/ansi"

	"github.com/NICE-DEV226/nice-api-hub/cli/internal/api"
	"github.com/NICE-DEV226/nice-api-hub/cli/internal/dl"
	"github.com/NICE-DEV226/nice-api-hub/cli/internal/fsnav"
	"github.com/NICE-DEV226/nice-api-hub/cli/internal/history"
	"github.com/NICE-DEV226/nice-api-hub/cli/internal/playlist"
	"github.com/NICE-DEV226/nice-api-hub/cli/internal/ui"
)

type resolvedMsg struct {
	res      *api.MediaResult
	playlist *api.Playlist
	err      error
}

// pendingDL is a download that has been chosen and is waiting for its folder.
type pendingDL struct {
	req      api.DownloadRequest
	fallback string
}

// thumbnail states
const (
	thumbNone = iota
	thumbLoading
	thumbReady
)

type thumbMsg struct {
	url string
	img image.Image
	err error
}

type dlStartMsg struct {
	ch     <-chan dlEvent
	cancel context.CancelFunc
}

const (
	pgInput = iota
	pgResolving
	pgResult
	pgDownloading
	pgPlaylist
	pgPlaylistDownloading
)

type playground struct {
	d     Deps
	w, h  int
	state int

	in   textinput.Model
	sp   spinner.Model
	bar  progress.Model
	tbl  *grid
	acts actionBar

	// where things were drawn last, for the mouse (relative to the view's top-left)
	gridY, gridX, actsY int
	inputY              int
	inputH              int
	chipY               int
	chipX0, chipX1      int

	// dir is where downloads are saved; picker is the folder chooser while it is open
	dir    string
	picker *folderPicker
	// escAt is when Esc was last pressed on the empty home screen: a second press within a few seconds quits
	escAt time.Time
	// ask: starting a download first asks where to save it. pending is the download waiting for that answer.
	ask     bool
	pending *pendingDL

	res            *api.MediaResult
	playlist       *api.Playlist
	playlistCP     *playlist.Checkpoint
	playlistStore  *playlist.Store
	playlistStatus []string
	opts           []dlOption         // what can be downloaded, in plain words
	cancel         context.CancelFunc // cancels the resolve in flight

	// the thumbnail of the media being shown
	thumb      image.Image
	thumbState int
	thumbTo    context.CancelFunc
	thumbLines []string // rendered for thumbCols x thumbRows
	thumbCols  int
	thumbRows  int
	thumbKey   [2]int // the box the cached lines were drawn for
	toast      flash

	// recent caches the history entries shown on the home screen; recentDirty reloads them
	recent      []history.Entry
	recentDirty bool

	dl struct {
		name     string
		done     int64
		total    int64
		ch       <-chan dlEvent
		cancel   context.CancelFunc
		finished chan struct{}
		speed    speedMeter
		started  time.Time
	}
}

func newPlayground(d Deps) *playground {
	in := textinput.New()
	in.Placeholder = "Paste a media or playlist URL here"
	in.CharLimit = 2048
	in.Prompt = "▸ "
	in.Focus()
	m := &playground{
		d:   d,
		in:  in,
		sp:  spinner.New(spinner.WithSpinner(spinner.MiniDot), spinner.WithStyle(ui.Title)),
		bar: newBar(40),
		dir: d.DownloadDir,
		ask: d.Session != nil && d.Session.AskWhereToSave(),
	}
	m.tbl = newGrid([]string{"DOWNLOAD AS", "DETAILS"}, []int{0, 24})
	m.recentDirty = true
	return m
}

func (m *playground) Capturing() bool { return m.state == pgInput || m.picker != nil }
func (m *playground) Activated() tea.Cmd {
	return textinput.Blink
}

func (m *playground) Init() tea.Cmd { return textinput.Blink }

// Close cancels any work in flight (called when the app quits).
func (m *playground) Close() {
	if m.cancel != nil {
		m.cancel()
	}
	if m.dl.cancel != nil {
		m.dl.cancel()
		if m.dl.finished != nil {
			<-m.dl.finished
		}
	}
}

func (m *playground) SetSize(w, h int) {
	m.w, m.h = w, h
	m.tbl.SetSize(maxInt(20, w-2), maxInt(4, h-13))
}

func (m *playground) Help() []key.Binding {
	b := func(k, h string) key.Binding { return key.NewBinding(key.WithKeys(k), key.WithHelp(k, h)) }
	if m.picker != nil {
		return []key.Binding{b("enter", "open / confirm"), b("←", "up"), b("↑", "shortcuts"), b("+", "new folder"), b("esc", "cancel")}
	}
	switch m.state {
	case pgInput:
		return []key.Binding{b("enter", "resolve"), b("tab", "save folder"), b("esc esc", "quit")}
	case pgResolving:
		return []key.Binding{b("esc", "cancel")}
	case pgDownloading:
		return []key.Binding{b("esc", "cancel download")}
	case pgPlaylistDownloading:
		return []key.Binding{b("esc", "cancel playlist")}
	case pgPlaylist:
		return []key.Binding{b("a", "download all"), b("f", "folder"), b("esc", "new URL")}
	}
	return []key.Binding{b("↑/↓", "select"), b("d", "download"), b("m", "mp3"), b("o", "open page"), b("f", "folder"), b("c", "copy link"), b("esc", "new URL")}
}

func (m *playground) resolve(url string) tea.Cmd {
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	m.cancel = cancel
	m.state, m.res = pgResolving, nil
	m.playlist = nil
	c := m.d.Client
	return tea.Batch(m.sp.Tick, func() tea.Msg {
		defer cancel()
		if looksLikePlaylist(url) {
			playlist, err := c.Playlist(ctx, url)
			return resolvedMsg{playlist: playlist, err: err}
		}
		res, err := c.Media(ctx, url)
		return resolvedMsg{res: res, err: err}
	})
}

// looksLikePlaylist reports whether the pasted link is a playlist page. A link to a video that merely carries a
// `list=` (copied while watching inside a playlist or a Mix, or a youtu.be share) is the video the person is on:
// they asked for that one, not for the whole list.
func looksLikePlaylist(raw string) bool {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return false
	}
	if strings.Contains(strings.ToLower(u.Path), "/playlist") {
		return true
	}
	q := u.Query()
	if q.Get("list") == "" || q.Get("v") != "" {
		return false
	}
	return !strings.EqualFold(strings.TrimPrefix(u.Hostname(), "www."), "youtu.be")
}

// buildRows fills the quality list from the resolved media.
func (m *playground) buildRows() {
	m.opts = buildOptions(m.res.Data)
	rows := make([][]string, len(m.opts))
	for i, o := range m.opts {
		rows[i] = []string{o.Label, o.Detail}
	}
	m.tbl.SetRows(rows)
	m.tbl.SetCursor(0)
}

func (m *playground) buildPlaylistRows() {
	rows := make([][]string, len(m.playlist.Entries))
	for i, entry := range m.playlist.Entries {
		detail := "pending"
		if i < len(m.playlistStatus) {
			switch m.playlistStatus[i] {
			case "done":
				detail = "downloaded"
			case "failed":
				detail = "failed · retry"
			}
		}
		if entry.DurationSeconds != nil {
			detail = ui.Duration(*entry.DurationSeconds) + " · " + detail
		}
		rows[i] = []string{fmt.Sprintf("%02d  %s", i+1, ui.Deref(entry.Title, "(untitled)")), detail}
	}
	m.tbl.SetRows(rows)
	m.tbl.SetCursor(0)
}

func (m *playground) loadPlaylistCheckpoint() {
	m.playlistCP, m.playlistStore = nil, nil
	if m.d.DataDir == "" {
		return
	}
	entries := make([]struct{ ID, URL string }, len(m.playlist.Entries))
	for i, entry := range m.playlist.Entries {
		entries[i] = struct{ ID, URL string }{ID: entry.ID, URL: entry.URL}
	}
	key := playlist.Key(m.playlist.SourceURL, entries)
	store := &playlist.Store{Path: filepath.Join(m.d.DataDir, "playlist-checkpoints.json")}
	cp, err := store.Load(key)
	if err != nil || cp == nil || len(cp.Items) != len(m.playlist.Entries) {
		return
	}
	for i := range cp.Items {
		if cp.Items[i].Status == "done" && cp.Items[i].Path != "" {
			if _, statErr := os.Stat(cp.Items[i].Path); statErr != nil {
				cp.Items[i].Status, cp.Items[i].Path = "pending", ""
			}
		}
		if cp.Items[i].Status == "downloading" {
			cp.Items[i].Status = "pending"
		}
		m.playlistStatus[i] = cp.Items[i].Status
	}
	m.playlistCP, m.playlistStore = cp, store
	m.toast.set(m.d.Now(), "Previous progress found; completed files will be skipped.", false)
}

func (m *playground) ensurePlaylistCheckpoint() {
	if m.playlistCP != nil {
		return
	}
	entries := make([]struct{ ID, URL string }, len(m.playlist.Entries))
	items := make([]playlist.Item, len(m.playlist.Entries))
	for i, entry := range m.playlist.Entries {
		entries[i] = struct{ ID, URL string }{ID: entry.ID, URL: entry.URL}
		items[i] = playlist.Item{ID: entry.ID, URL: entry.URL, Title: ui.Deref(entry.Title, "(untitled)"), Status: "pending"}
	}
	m.playlistCP = &playlist.Checkpoint{Key: playlist.Key(m.playlist.SourceURL, entries), SourceURL: m.playlist.SourceURL, Title: ui.Deref(m.playlist.Title, "Playlist"), Items: items}
	if m.d.DataDir != "" {
		m.playlistStore = &playlist.Store{Path: filepath.Join(m.d.DataDir, "playlist-checkpoints.json")}
		_ = m.playlistStore.Save(*m.playlistCP)
	}
}

func (m *playground) selectedOption() *dlOption {
	i := m.tbl.Cursor()
	if m.res == nil || i < 0 || i >= len(m.opts) {
		return nil
	}
	return &m.opts[i]
}

func (m *playground) startDownload(req api.DownloadRequest, fallback string) tea.Cmd {
	ctx, cancel := context.WithCancel(context.Background())
	ch := make(chan dlEvent, 32)
	opts := DownloadOptions{Client: m.d.Client, Request: req, Dest: m.dir, Fallback: fallback, Unique: true}
	m.dl.name, m.dl.done, m.dl.total, m.dl.speed, m.dl.started = "", 0, -1, speedMeter{}, m.d.Now()
	finished := make(chan struct{})
	m.dl.finished = finished
	m.dl.cancel = cancel
	m.state = pgDownloading
	go func() {
		res, err := Transfer(ctx, opts,
			func(s *api.DownloadStream) {
				name := s.Filename
				if name == "" {
					name = fallback
				}
				ch <- dlEvent{kind: "start", name: name, total: s.ContentLength}
			},
			func(done, total int64) {
				select {
				case ch <- dlEvent{kind: "progress", done: done, total: total}:
				default:
				}
			})
		close(finished)
		ch <- dlEvent{kind: "done", res: res, err: err}
	}()
	return func() tea.Msg { return dlStartMsg{ch: ch, cancel: cancel} }
}

func (m *playground) startPlaylistDownload() tea.Cmd {
	ctx, cancel := context.WithCancel(context.Background())
	ch := make(chan dlEvent, 32)
	m.ensurePlaylistCheckpoint()
	checkpoint := *m.playlistCP
	// Share the items slice: the worker is the only writer while it runs, and
	// m.playlistCP.Items must reflect the final statuses so "Resume remaining"
	// in the same session does not start from a stale checkpoint.
	checkpoint.Items = m.playlistCP.Items
	store := m.playlistStore
	m.state = pgPlaylistDownloading
	m.playlistStatus = make([]string, len(m.playlist.Entries))
	m.dl.name, m.dl.done, m.dl.total, m.dl.speed, m.dl.started = "", 0, -1, speedMeter{}, m.d.Now()
	finished := make(chan struct{})
	m.dl.finished = finished
	m.dl.cancel = cancel
	go func() {
		defer close(ch)
		for i, entry := range m.playlist.Entries {
			if checkpoint.Items[i].Status == "done" && checkpoint.Items[i].Path != "" {
				if _, err := os.Stat(checkpoint.Items[i].Path); err == nil {
					continue
				}
				checkpoint.Items[i].Status, checkpoint.Items[i].Path = "pending", ""
			}
			checkpoint.Items[i].Status = "downloading"
			checkpoint.Items[i].Attempts++
			if store != nil {
				_ = store.Save(checkpoint)
			}
			fallback := fmt.Sprintf("playlist-%03d.mp4", i+1)
			res, err := Transfer(ctx, DownloadOptions{
				Client: m.d.Client, Request: api.DownloadRequest{URL: entry.URL, Kind: "video"},
				Dest: m.dir, Fallback: fallback, Unique: true,
			}, func(s *api.DownloadStream) {
				name := s.Filename
				if name == "" {
					name = fallback
				}
				ch <- dlEvent{kind: "start", index: i, name: name, total: s.ContentLength}
			}, func(done, total int64) {
				select {
				case ch <- dlEvent{kind: "progress", index: i, done: done, total: total}:
				default:
				}
			})
			ch <- dlEvent{kind: "done", index: i, res: res, err: err}
			if err == nil {
				checkpoint.Items[i].Status = "done"
				checkpoint.Items[i].Path = res.Path
				checkpoint.Items[i].LastError = ""
			} else if errors.Is(err, context.Canceled) {
				checkpoint.Items[i].Status = "pending"
			} else {
				checkpoint.Items[i].Status = "failed"
				checkpoint.Items[i].LastError = err.Error()
			}
			if store != nil {
				_ = store.Save(checkpoint)
			}
			if err != nil && errors.Is(err, context.Canceled) {
				close(finished)
				return
			}
		}
		close(finished)
		ch <- dlEvent{kind: "playlist-done"}
	}()
	return func() tea.Msg { return dlStartMsg{ch: ch, cancel: cancel} }
}

func (m *playground) Update(msg tea.Msg) tea.Cmd {
	now := m.d.Now()
	switch msg := msg.(type) {
	case resolvedMsg:
		m.cancel = nil
		if m.state != pgResolving {
			return nil
		}
		if msg.err != nil {
			m.state = pgInput
			m.in.Focus()
			text := msg.err.Error()
			var p *api.Problem
			if errors.As(msg.err, &p) && p.Hint() != "" {
				text += " — " + p.Hint()
			}
			m.toast.set(now, text, true)
			return textinput.Blink
		}
		if msg.playlist != nil {
			m.playlist, m.playlistStatus, m.state = msg.playlist, make([]string, len(msg.playlist.Entries)), pgPlaylist
			m.toast = flash{} // before the checkpoint lookup: it may raise its own notice, which must survive
			m.loadPlaylistCheckpoint()
			m.in.Blur()
			m.buildPlaylistRows()
			if msg.playlist.Truncated && m.playlistCP == nil {
				m.toast.set(m.d.Now(), fmt.Sprintf("Long playlist: showing the first %d videos.", len(msg.playlist.Entries)), false)
			}
			return nil
		}
		m.res, m.state = msg.res, pgResult
		m.in.Blur()
		m.buildRows()
		m.toast = flash{}
		return m.fetchThumb()
	case thumbMsg:
		if m.res == nil || m.res.Data.Thumbnail == nil || *m.res.Data.Thumbnail != msg.url {
			return nil // an answer for a link that is no longer on screen
		}
		if msg.err != nil || msg.img == nil {
			m.thumb, m.thumbState = nil, thumbNone
			return nil
		}
		m.thumb, m.thumbState, m.thumbLines = msg.img, thumbReady, nil
	case dlStartMsg:
		m.dl.ch, m.dl.cancel = msg.ch, msg.cancel
		return tea.Batch(m.sp.Tick, waitEvent(msg.ch))
	case dlEvent:
		if m.state != pgDownloading && m.state != pgPlaylistDownloading {
			return nil
		}
		switch msg.kind {
		case "start":
			m.dl.name, m.dl.total = msg.name, msg.total
			if m.state == pgPlaylistDownloading && msg.index < len(m.playlistStatus) {
				m.playlistStatus[msg.index] = "downloading"
			}
			return waitEvent(m.dl.ch)
		case "progress":
			m.dl.done, m.dl.total = msg.done, msg.total
			m.dl.speed.add(now, msg.done)
			return waitEvent(m.dl.ch)
		case "done":
			if m.state == pgPlaylistDownloading {
				if errors.Is(msg.err, context.Canceled) {
					m.state = pgPlaylist
					m.dl.cancel, m.dl.ch = nil, nil
					m.toast.set(now, "Playlist download cancelled.", true)
					return nil
				}
				if msg.index < len(m.playlistStatus) {
					m.playlistStatus[msg.index] = "done"
					if msg.err != nil {
						m.playlistStatus[msg.index] = "failed"
					} else if m.d.History != nil && m.playlist != nil && msg.index < len(m.playlist.Entries) {
						m.recentDirty = true
						entry := m.playlist.Entries[msg.index]
						_, _ = m.d.History.Add(history.Entry{
							URL:      entry.URL,
							Title:    ui.Deref(entry.Title, ""),
							Platform: m.playlist.Platform,
							Kind:     "video",
							Path:     msg.res.Path,
							Bytes:    msg.res.Bytes,
						})
					}
				}
				return waitEvent(m.dl.ch)
			}
			m.state = pgResult
			m.dl.cancel, m.dl.ch = nil, nil
			switch {
			case errors.Is(msg.err, context.Canceled):
				m.toast.set(now, "Download cancelled.", true)
			case errors.Is(msg.err, dl.ErrExists):
				m.toast.set(now, "That file already exists here; move it away and retry.", true)
			case msg.err != nil:
				m.toast.set(now, "Download failed: "+msg.err.Error(), true)
			default:
				if m.d.History != nil && m.res != nil {
					m.recentDirty = true
					kind := "video"
					height := 0
					audioFormat := ""
					if o := m.selectedOption(); o != nil {
						kind = o.Req.Kind
						height = o.Req.MaxHeight
						audioFormat = o.Req.AudioFormat
					}
					_, _ = m.d.History.Add(history.Entry{
						URL:         m.res.Data.SourceURL,
						Title:       ui.Deref(m.res.Data.Title, ""),
						Platform:    m.res.Data.Platform,
						Kind:        kind,
						MaxHeight:   height,
						AudioFormat: audioFormat,
						Path:        msg.res.Path,
						Bytes:       msg.res.Bytes,
					})
				}
				home, _ := m.d.FS.Home()
				m.toast.set(now, fmt.Sprintf("Saved %s (%s in %s) in %s", filepath.Base(msg.res.Path), ui.Bytes(msg.res.Bytes),
					msg.res.Elapsed.Round(100*time.Millisecond), fsnav.Short(filepath.Dir(msg.res.Path), home, 40)), false)
			}
		case "playlist-done":
			m.state = pgPlaylist
			m.dl.cancel, m.dl.ch = nil, nil
			m.buildPlaylistRows()
			m.toast.set(now, "Playlist download finished.", false)
		}
	case spinner.TickMsg:
		if m.state == pgResolving || m.state == pgDownloading {
			var cmd tea.Cmd
			m.sp, cmd = m.sp.Update(msg)
			return cmd
		}
	case tea.KeyMsg:
		if m.picker != nil {
			cmd := m.picker.Update(msg)
			return tea.Batch(cmd, m.applyPicker())
		}
		return m.onKey(msg)
	}
	return nil
}

func (m *playground) openPicker() tea.Cmd {
	var recent []string
	if m.d.Session != nil {
		recent = m.d.Session.RecentDirs()
	}
	m.picker = newFolderPicker(m.d.FS, m.dir, m.d.DownloadDir, recent)
	return nil
}

// beginDownload starts a download, first asking where to save it unless the person turned that question off.
func (m *playground) beginDownload(req api.DownloadRequest, fallback string) tea.Cmd {
	if !m.ask {
		return m.startDownload(req, fallback)
	}
	m.pending = &pendingDL{req, fallback}
	var recent []string
	if m.d.Session != nil {
		recent = m.d.Session.RecentDirs()
	}
	m.picker = newFolderPicker(m.d.FS, m.dir, m.d.DownloadDir, recent).forDownload(m.ask)
	return nil
}

// applyPicker takes the picker's answer, if it gave one, and closes it. A chosen folder starts the download
// that was waiting for it; cancelling drops that download and leaves the results on screen.
func (m *playground) applyPicker() tea.Cmd {
	if m.picker == nil {
		return nil
	}
	if m.picker.askChange {
		m.picker.askChange = false
		m.ask = m.picker.ask
		if m.d.Session != nil {
			_ = m.d.Session.SetAskWhereToSave(m.ask)
		}
	}
	if !m.picker.done {
		return nil
	}
	chosen := m.picker.chosen
	m.picker = nil
	pending := m.pending
	m.pending = nil
	if chosen == "" {
		return nil
	}
	m.dir = chosen
	now := m.d.Now()
	if m.d.Session != nil {
		if err := m.d.Session.SetDownloadDir(chosen); err != nil {
			m.toast.set(now, "Using "+chosen+" for now, but could not remember it: "+err.Error(), true)
		}
	}
	if pending != nil {
		return m.startDownload(pending.req, pending.fallback)
	}
	m.toast.set(now, "Saving to "+m.shortDir(80), false)
	return nil
}

func (m *playground) shortDir(max int) string {
	home, _ := m.d.FS.Home()
	return fsnav.Short(m.dir, home, max)
}

func (m *playground) onKey(msg tea.KeyMsg) tea.Cmd {
	now := m.d.Now()
	k := msg.String()
	switch m.state {
	case pgInput:
		if k == "tab" {
			return m.openPicker()
		}
		if k == "esc" {
			switch {
			case m.in.Value() != "": // first, clear what was typed
				m.in.SetValue("")
			case !m.escAt.IsZero() && now.Sub(m.escAt) < 3*time.Second:
				return func() tea.Msg { return quitMsg{} }
			default:
				m.escAt = now
				m.toast.set(now, "Press Esc again to quit (or ctrl+c)", false)
			}
			return nil
		}
		if k == "enter" {
			url := strings.TrimSpace(m.in.Value())
			if url == "" {
				return nil
			}
			m.toast = flash{}
			return m.resolve(url)
		}
		var cmd tea.Cmd
		m.in, cmd = m.in.Update(msg)
		return cmd
	case pgResolving:
		if k == "esc" && m.cancel != nil {
			m.cancel()
			m.state = pgInput
			m.in.Focus()
			m.toast.set(now, "Cancelled.", true)
			return textinput.Blink
		}
	case pgDownloading:
		if k == "esc" && m.dl.cancel != nil {
			m.dl.cancel()
		}
	case pgPlaylistDownloading:
		if k == "esc" && m.dl.cancel != nil {
			m.dl.cancel()
		}
	case pgPlaylist:
		switch k {
		case "a", "enter":
			return m.startPlaylistDownload()
		case "f", "tab":
			return m.openPicker()
		case "esc", "/":
			m.playlist = nil
			m.state = pgInput
			m.in.Focus()
			return textinput.Blink
		default:
			m.tbl.Key(k)
		}
	case pgResult:
		switch k {
		case "f", "tab":
			return m.openPicker()
		case "esc", "/":
			m.state = pgInput
			m.in.Focus()
			return textinput.Blink
		case "d", "enter":
			if o := m.selectedOption(); o != nil {
				return m.beginDownload(o.Req, o.Fallback)
			}
		case "m":
			for i := range m.opts {
				if m.opts[i].MP3 {
					m.tbl.SetCursor(i)
					return m.beginDownload(m.opts[i].Req, m.opts[i].Fallback)
				}
			}
		case "o":
			if err := m.d.OpenURL(m.res.Data.SourceURL); err != nil {
				m.toast.set(now, "Could not open the page: "+err.Error(), true)
			}
		case "c":
			if o := m.selectedOption(); o != nil && o.LinkURL != "" {
				m.toast.set(now, "Link copied (if your terminal supports OSC 52).", false)
				return m.d.Copy(o.LinkURL)
			}
		default:
			m.tbl.Key(k)
		}
	}
	return nil
}

// ---- view -------------------------------------------------------------------------

// inputBox draws the link field: a filled field (a real pill in round mode) that gets lighter while it has focus.
// tall gives the roomy version used in the middle of the home screen.
func (m *playground) inputBox(width int, tall bool) string {
	focused := m.in.Focused()
	// the field's own styles must carry the fill colour, or the text would punch holes in it
	m.in.PromptStyle = ui.FieldText(ui.Title, focused)
	m.in.TextStyle = ui.FieldText(lipgloss.NewStyle().Foreground(ui.Text), focused)
	m.in.PlaceholderStyle = ui.FieldText(ui.MutedText, focused)
	m.in.Cursor.TextStyle = ui.FieldText(lipgloss.NewStyle(), focused)
	m.in.Cursor.Style = lipgloss.NewStyle().Foreground(ui.Accent).Background(ui.FieldBGFocus) // drawn reversed: an accent block

	padX := 2
	if tall {
		padX = 3
	}
	inner := width - 2 // between the two edge cells
	// The field prints: prompt, up to Width characters of the value, and the cursor. Leave slack so it can never wrap.
	room := inner - padX - 1
	if w := maxInt(8, room-lipgloss.Width(m.in.Prompt)-2); w != m.in.Width {
		m.in.Width = w
		m.in.SetCursor(m.in.Position()) // the field keeps a scroll offset from its old width: recompute it
	}
	row := ui.FieldRow(ansi.Truncate(m.in.View(), room, ""), inner, padX, focused)
	box := ui.Field(row, width, focused, tall)
	m.inputH = strings.Count(box, "\n") + 1
	return box
}

// folderLine is "Save to  ~/Downloads   [Tab Change]" and remembers where it is for clicks.
func (m *playground) folderLine(width int, shortcut string) string {
	label := ui.MutedText.Render("Save to  ")
	path := lipgloss.NewStyle().Bold(true).Render(m.shortDir(maxInt(12, width-24)))
	btn := ui.KeyPill(shortcut, "Change")
	return label + path + "  " + btn
}

func (m *playground) View() string {
	if m.picker != nil {
		return m.picker.View(m.w, m.h)
	}
	var out string
	switch m.state {
	case pgResult:
		out = m.resultScreen()
	case pgPlaylist:
		out = m.playlistScreen()
	case pgPlaylistDownloading:
		out = m.centered(m.playlistDownloadScreen())
	case pgDownloading:
		out = m.centered(m.downloadLines())
	default:
		out = m.homeScreen()
	}
	return out
}

func (m *playground) playlistScreen() string {
	width := maxInt(30, m.w-2)
	title := ui.Deref(m.playlist.Title, "Playlist")
	m.tbl.SetSize(width, minInt(len(m.playlist.Entries)+gridHeaderLines, maxInt(gridHeaderLines+3, m.h-14)))
	m.gridX = 1
	var b strings.Builder
	b.WriteString(indent(m.inputBox(width, false), " "))
	b.WriteString("\n\n ")
	b.WriteString(ui.Bold.Render(ui.Truncate(title, width)))
	b.WriteString("\n ")
	b.WriteString(ui.MutedText.Render(m.playlistSummary()))
	b.WriteString("\n\n ")
	b.WriteString(m.tbl.View())
	m.gridY = strings.Count(b.String(), "\n") - len(m.playlist.Entries) + 1
	b.WriteString("\n\n ")
	m.actsY = strings.Count(b.String(), "\n")
	label := "Download all"
	if m.playlistCP != nil {
		label = "Resume remaining"
	}
	b.WriteString(m.acts.Render([]action{{"a", label}, {"f", "Folder"}, {"esc", "New URL"}}))
	b.WriteString("\n\n ")
	b.WriteString(m.folderLine(m.w, "f"))
	m.chipY = strings.Count(b.String(), "\n")
	m.chipX0, m.chipX1 = 1, 1+lipgloss.Width(m.folderLine(m.w, "f"))
	return b.String()
}

func (m *playground) playlistDownloadScreen() []string {
	done := 0
	for _, status := range m.playlistStatus {
		if status == "done" {
			done++
		}
	}
	total := len(m.playlist.Entries)
	bar := ui.Bar(int64(done), int64(total), minInt(40, maxInt(10, m.w-14)))
	lines := []string{
		ui.Bold.Render(ui.Deref(m.playlist.Title, "Playlist")),
		ui.MutedText.Render(m.playlistSummary()),
		"",
		bar + " " + ui.MutedText.Render(fmt.Sprintf("%d/%d", done, total)),
		"",
	}
	for i, entry := range m.playlist.Entries {
		status := m.playlistStatus[i]
		if status == "" {
			status = "pending"
		}
		lines = append(lines, fmt.Sprintf("%s %02d  %s", playlistStatusMark(status), i+1, ui.Truncate(ui.Deref(entry.Title, "(untitled)"), maxInt(20, m.w-20))))
	}
	lines = append(lines, "", ui.MutedText.Render("esc to cancel · completed items are kept"))
	return lines
}

func (m *playground) playlistSummary() string {
	done, failed, active := 0, 0, 0
	for _, status := range m.playlistStatus {
		switch status {
		case "done":
			done++
		case "failed":
			failed++
		case "downloading":
			active++
		}
	}
	parts := []string{fmt.Sprintf("%d videos", len(m.playlist.Entries)), fmt.Sprintf("%d downloaded", done)}
	if active > 0 {
		parts = append(parts, fmt.Sprintf("%d active", active))
	}
	if failed > 0 {
		parts = append(parts, fmt.Sprintf("%d failed", failed))
	}
	return strings.Join(parts, " · ")
}

func playlistStatusMark(status string) string {
	switch status {
	case "done":
		return ui.OK.Render("✓")
	case "failed":
		return ui.Danger.Render("✗")
	case "downloading":
		return ui.Title.Render("↓")
	default:
		return ui.MutedText.Render("·")
	}
}

// centered places a block of lines in the middle of the view, a little above the exact centre like a search page.
func (m *playground) centered(lines []string) string {
	top := maxInt(0, (m.h-len(lines))*2/5)
	var b strings.Builder
	b.WriteString(strings.Repeat("\n", top))
	for i, l := range lines {
		if i > 0 {
			b.WriteString("\n")
		}
		b.WriteString(lipgloss.PlaceHorizontal(m.w, lipgloss.Center, l))
	}
	return b.String()
}

// recentDownloads returns the cached history entries, newest first, reloading the store when dirty.
func (m *playground) recentDownloads() []history.Entry {
	if !m.recentDirty {
		return m.recent
	}
	m.recentDirty = false
	m.recent = nil
	if m.d.History == nil {
		return nil
	}
	if all, err := m.d.History.List(); err == nil {
		m.recent = all
	}
	return m.recent
}

// recentLine renders one history entry: title on the left, muted platform and age on the right.
func (m *playground) recentLine(e history.Entry, now time.Time, inner int) string {
	title := e.Title
	if title == "" {
		title = e.URL
	}
	meta := joinDot(e.Platform, ui.Ago(e.At, now))
	metaW := lipgloss.Width(meta)
	tw := maxInt(4, inner-metaW-1)
	t := ui.Truncate(title, tw)
	pad := inner - lipgloss.Width(t) - metaW
	if pad < 1 {
		pad = 1
	}
	return t + strings.Repeat(" ", pad) + ui.MutedText.Render(meta)
}

// homeScreen is the resting state: a "New download" panel beside a "Recent" panel on wide
// terminals, stacked on narrow ones. No logo: the header already says nah.
func (m *playground) homeScreen() string {
	now := m.d.Now()
	margin := 1
	avail := maxInt(20, m.w-2*margin)
	wide := m.w >= 90

	var leftW, rightW, gap int
	if wide {
		gap = 2
		leftW = (avail - gap) * 3 / 5
		rightW = avail - gap - leftW
	} else {
		leftW, rightW = avail, avail
	}

	// ---- left panel: the URL field, the platforms hint, the save folder ----
	inner := leftW - 4 // panel border + padding
	var body []string
	body = append(body, "")
	inputLines := strings.Split(m.inputBox(inner, false), "\n")
	inputIdx := len(body)
	body = append(body, inputLines...)
	body = append(body, "")
	if m.state == pgResolving {
		body = append(body, " "+m.sp.View()+" Resolving… "+ui.MutedText.Render("(extraction can take ~10 s)"))
	} else {
		body = append(body, " "+ui.MutedText.Render(ui.Truncate("YouTube, TikTok, X, Instagram, Facebook, SoundCloud and more", inner-1)))
	}
	body = append(body, "")
	folderIdx := len(body)
	chip := m.folderLine(inner, "tab") // already sized to fit: do not rune-truncate styled text
	body = append(body, chip)
	body = append(body, "")

	left := panelNote("New download", "", strings.Join(body, "\n"), leftW)
	leftH := len(body) + 3 // two border rows plus the header line

	// the recent panel: beside the input on wide terminals, under it on narrow ones
	var right string
	var rows int
	if wide {
		rows = len(body) // same height as the download panel
		right = m.recentPanel(rows, rightW-4)
	} else {
		entries := len(m.recentDownloads())
		rows = minInt(maxInt(entries, 1), 6) // at least the empty-state hint if it fits
		if fit := m.h - leftH - 6; rows > fit {
			rows = maxInt(0, fit)
		}
		if rows > 0 {
			right = m.recentPanel(rows, rightW-4)
		}
	}

	// the toast spans the whole column under the panels: inside one it would be truncated away
	toastH := 0
	if m.toast.visible(now) {
		toastH = 2
	}

	blockH := leftH + toastH
	if right != "" {
		if wide {
			blockH = maxInt(leftH, strings.Count(right, "\n")+1) + toastH
		} else {
			blockH = leftH + 2 + strings.Count(right, "\n") + 1 + toastH
		}
	}
	top := maxInt(0, (m.h-blockH)*2/5)
	leftTop := top

	// remember where the clickable things are (panel border + header + body index)
	m.inputY = leftTop + 2 + inputIdx
	m.inputH = len(inputLines)
	m.chipY = leftTop + 2 + folderIdx
	m.chipX0 = margin + 2
	m.chipX1 = margin + 2 + lipgloss.Width(chip)

	var block string
	if wide {
		block = lipgloss.JoinHorizontal(lipgloss.Top, left, strings.Repeat(" ", gap), right)
	} else if right != "" {
		block = left + "\n\n" + right
	} else {
		block = left
	}
	if toastH > 0 {
		style := ui.OK
		if m.toast.bad {
			style = ui.Danger
		}
		block += "\n\n" + style.Render(ui.Truncate(m.toast.text, avail))
	}
	return strings.Repeat("\n", top) + indent(block, " ")
}

// recentPanel draws the "Recent" panel with up to rows entries; extra body lines stay blank so
// the panel matches the height of the download panel beside it.
func (m *playground) recentPanel(rows, inner int) string {
	entries := m.recentDownloads()
	now := m.d.Now()
	note := ""
	if len(entries) > 0 {
		note = fmt.Sprintf("%d", minInt(len(entries), rows))
	}
	var body []string
	if len(entries) == 0 {
		body = append(body, " "+ui.MutedText.Render(ui.Truncate("Nothing yet — downloads from this computer show up here.", inner-1)))
	}
	for i := 0; i < rows && i < len(entries); i++ {
		body = append(body, " "+m.recentLine(entries[i], now, inner-1))
	}
	for len(body) < rows {
		body = append(body, "")
	}
	return panelNote("Recent", note, strings.Join(body, "\n"), inner+4)
}

func joinDot(parts ...string) string {
	var out []string
	for _, p := range parts {
		if p != "" {
			out = append(out, p)
		}
	}
	return strings.Join(out, " · ")
}

func (m *playground) downloadLines() []string {
	name := m.dl.name
	if name == "" {
		return []string{m.sp.View() + " Preparing the file… " + ui.MutedText.Render("(esc to cancel)")}
	}
	name = ui.Truncate(name, maxInt(20, m.w-8))
	rate := ""
	if m.dl.speed.bps > 0 {
		rate = ui.Bytes(int64(m.dl.speed.bps)) + "/s"
	}
	elapsed := ""
	if !m.dl.started.IsZero() {
		elapsed = ui.Duration(m.d.Now().Sub(m.dl.started).Seconds())
	}
	where := ui.MutedText.Render("to " + m.shortDir(maxInt(12, m.w-10)))
	if m.dl.total > 0 {
		pct := float64(m.dl.done) / float64(m.dl.total)
		meta := joinDot(fmt.Sprintf("%s / %s", ui.Bytes(m.dl.done), ui.Bytes(m.dl.total)), rate, elapsed)
		return []string{ui.Bold.Render(name), where, "", fmt.Sprintf("%s %3.0f%%", m.bar.ViewAs(pct), pct*100), ui.MutedText.Render(meta), "", ui.MutedText.Render("esc to cancel")}
	}
	meta := joinDot(rate, elapsed)
	return []string{ui.Bold.Render(name), where, "", fmt.Sprintf("%s %s streamed", m.sp.View(), ui.Bytes(m.dl.done)), ui.MutedText.Render(joinDot("merged on the fly, size unknown", meta)), "", ui.MutedText.Render("esc to cancel")}
}

// Mouse: click the folder line to choose where to save, a row to select it, a button to act, the wheel to scroll.
func (m *playground) Mouse(msg tea.MouseMsg) tea.Cmd {
	if m.picker != nil {
		cmd := m.picker.Mouse(msg)
		return tea.Batch(cmd, m.applyPicker())
	}
	switch m.state {
	case pgInput:
		if !isLeftClick(msg) {
			return nil
		}
		if msg.Y == m.chipY && msg.X >= m.chipX0 && msg.X < m.chipX1 {
			return m.openPicker()
		}
		if msg.Y >= m.inputY && msg.Y < m.inputY+maxInt(1, m.inputH) {
			m.in.Focus()
			return textinput.Blink
		}
	case pgResult:
		if d := wheelDelta(msg); d != 0 {
			m.tbl.Wheel(d)
			return nil
		}
		if !isLeftClick(msg) {
			return nil
		}
		if msg.Y == m.chipY && msg.X >= m.chipX0 && msg.X < m.chipX1 {
			return m.openPicker()
		}
		if msg.Y == m.actsY {
			if k, ok := m.acts.Hit(msg.X - 1); ok {
				return m.onKey(keyMsg(k))
			}
			return nil
		}
		if row, ok := m.tbl.Click(msg.X-m.gridX, msg.Y-m.gridY); ok {
			if row == m.tbl.Cursor() {
				return m.onKey(keyMsg("d")) // a second click on the highlighted row downloads it
			}
			m.tbl.SetCursor(row)
		}
	case pgPlaylist:
		if d := wheelDelta(msg); d != 0 {
			m.tbl.Wheel(d)
			return nil
		}
		if !isLeftClick(msg) {
			return nil
		}
		if msg.Y == m.chipY && msg.X >= m.chipX0 && msg.X < m.chipX1 {
			return m.openPicker()
		}
		if msg.Y == m.actsY {
			if k, ok := m.acts.Hit(msg.X - 1); ok {
				return m.onKey(keyMsg(k))
			}
		}
		if row, ok := m.tbl.Click(msg.X-m.gridX, msg.Y-m.gridY); ok {
			m.tbl.SetCursor(row)
		}
	}
	return nil
}

func newBar(width int) progress.Model {
	// one flat colour: the accent (progress bars take a plain colour string, so pick the shade for the background)
	c := "#58A6FF"
	if !lipgloss.HasDarkBackground() {
		c = "#0969DA"
	}
	return progress.New(progress.WithSolidFill(c), progress.WithWidth(width), progress.WithoutPercentage())
}
