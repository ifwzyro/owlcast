package handler

import (
	"net/http"
	"sync"
)

var (
	once       sync.Once
	appHandler http.Handler
	initErr    error
)

func Handler(w http.ResponseWriter, r *http.Request) {
	once.Do(func() {
		srv, _, err := NewServer()
		if err != nil {
			initErr = err
			return
		}
		appHandler = srv.Router(false)
	})

	if initErr != nil {
		http.Error(w, "Owlcast initialization error: "+initErr.Error(), http.StatusInternalServerError)
		return
	}
	appHandler.ServeHTTP(w, r)
}
