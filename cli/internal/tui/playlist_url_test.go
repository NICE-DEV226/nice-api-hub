package tui

import "testing"

func TestLooksLikePlaylist(t *testing.T) {
	cases := []struct {
		url  string
		want bool
	}{
		{"https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf", true},
		{"  https://www.youtube.com/playlist?list=PL1  ", true},
		{"https://music.youtube.com/playlist?list=OLAK5uy_x", true},
		{"https://soundcloud.com/artist/sets/album/playlist", true},
		{"https://www.youtube.com/?list=PL1", true},
		// A video opened from inside a playlist or a Mix is that video, not the list.
		{"https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1&index=3", false},
		{"https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=RDdQw4w9WgXcQ", false},
		{"https://youtu.be/dQw4w9WgXcQ?list=PL1", false},
		{"https://www.youtube.com/watch?v=dQw4w9WgXcQ", false},
		{"https://www.tiktok.com/@u/video/1", false},
		{"not a url %%", false},
		{"", false},
	}
	for _, c := range cases {
		if got := looksLikePlaylist(c.url); got != c.want {
			t.Errorf("looksLikePlaylist(%q) = %v, want %v", c.url, got, c.want)
		}
	}
}
