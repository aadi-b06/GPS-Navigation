#include "crow_all.h"
#include "graph.h"
#include "dijkstra.h"
#include "yen.h"
#include <filesystem>
#include <iostream>
#include <memory>
#include <utility>
#include <vector>

using namespace std;

namespace {
string resolveDataPath(const string& filename) {
    namespace fs = filesystem;
    const vector<fs::path> candidates = {
        fs::path("data") / filename,
        fs::path("..") / "data" / filename,
        fs::path("..") / ".." / "data" / filename
    };
    for (const auto& candidate : candidates) {
        if (fs::exists(candidate)) {
            return candidate.string();
        }
    }
    return (fs::path("data") / filename).string();
}
}

int main() {
    Graph graph;
    graph.loadFromCSV(resolveDataPath("nodes.csv"), resolveDataPath("edges.csv"));

    crow::App<crow::CORSHandler> app;
    auto& cors = app.get_middleware<crow::CORSHandler>();
    cors.global()
        .origin("*")
        .methods("GET"_method);

    // route lookup endpoint
    CROW_ROUTE(app, "/api/route")
    .methods("GET"_method)
    ([&graph](const crow::request& req) {
        const char* source_name_char = req.url_params.get("source");
        const char* dest_name_char = req.url_params.get("destination");
        const char* traffic_char = req.url_params.get("traffic");

        if (!source_name_char || !dest_name_char) {
            crow::json::wvalue err;
            err["error"] = "Missing source or destination parameters.";
            return crow::response(400, err);
        }

        string source_name(source_name_char);
        string dest_name(dest_name_char);
        bool heavy_traffic = (traffic_char && string(traffic_char) == "heavy");

        int source_id = -1;
        int dest_id = -1;

        for (const auto& pair : graph.getAllNodes()) {
            if (pair.second->name == source_name) {
                source_id = pair.first;
            }
            if (pair.second->name == dest_name) {
                dest_id = pair.first;
            }
        }

        if (source_id == -1 || dest_id == -1) {
            crow::json::wvalue err;
            err["error"] = "Source or destination not found in graph.";
            return crow::response(404, err);
        }

        // fastest + 3 alternates
        auto all_paths = yenKShortestPaths(graph, source_id, dest_id, 4, heavy_traffic);

        if (all_paths.empty()) {
            crow::json::wvalue err;
            err["error"] = "No routes found.";
            return crow::response(404, err);
        }

        crow::json::wvalue response;
        crow::json::wvalue paths_json;

        for (size_t i = 0; i < all_paths.size(); i++) {
            const auto& p = all_paths[i];

            crow::json::wvalue route_json;
            route_json["distance"] = p.total_distance;
            route_json["time"] = p.total_time;

            crow::json::wvalue node_ids_json;
            int node_index = 0;

            for (int node_id : p.node_ids) {
                node_ids_json[node_index++] = node_id;
            }

            route_json["nodes"] = move(node_ids_json);
            paths_json[i] = move(route_json);
        }

        response["paths"] = move(paths_json);
        return crow::response(response);
    });

    app.port(18080).multithreaded().run();
    return 0;
}
