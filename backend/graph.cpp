#include "graph.h"
#include <fstream>
#include <sstream>
#include <iostream>

using namespace std;

void Graph::addNode(shared_ptr<Node> node) {
    if (node) {
        nodes[node->id] = node;
    }
}

void Graph::addEdge(shared_ptr<Edge> edge) {
    if (edge) {
        adjacency_list[edge->source_id].push_back(edge);
    }
}

shared_ptr<Node> Graph::getNode(int id) const {
    auto it = nodes.find(id);
    if (it != nodes.end()) {
        return it->second;
    }
    return nullptr;
}

const vector<shared_ptr<Edge>>& Graph::getEdges(int node_id) const {
    static const vector<shared_ptr<Edge>> empty;
    auto it = adjacency_list.find(node_id);
    if (it != adjacency_list.end()) {
        return it->second;
    }
    return empty;
}

unordered_map<int, shared_ptr<Node>> Graph::getAllNodes() const {
    return nodes;
}

bool Graph::nodeExists(int id) const {
    return nodes.count(id) > 0;
}

void Graph::loadFromCSV(const string& nodes_file, const string& edges_file) {
    ifstream nodes_stream(nodes_file);
    if (!nodes_stream.is_open()) {
        cerr << "Error: Could not open nodes file: " << nodes_file << endl;
        return;
    }

    string line;
    getline(nodes_stream, line); // skip header

    while (getline(nodes_stream, line)) {
        if (line.empty()) continue;

        stringstream ss(line);
        string id_str, name, lat_str, lon_str;

        getline(ss, id_str, ',');
        getline(ss, name, ',');
        getline(ss, lat_str, ',');
        getline(ss, lon_str, ',');

        try {
            int id = stoi(id_str);
            double lat = stod(lat_str);
            double lon = stod(lon_str);

            addNode(make_shared<Node>(id, name, lat, lon));
        }
        catch (...) {
            cerr << "Error parsing node line: " << line << endl;
        }
    }

    nodes_stream.close();

    ifstream edges_stream(edges_file);
    if (!edges_stream.is_open()) {
        cerr << "Error: Could not open edges file: " << edges_file << endl;
        return;
    }

    getline(edges_stream, line); // skip header

    while (getline(edges_stream, line)) {
        if (line.empty()) continue;

        stringstream ss(line);
        string src_str, dst_str, dist_str, time_str;

        getline(ss, src_str, ',');
        getline(ss, dst_str, ',');
        getline(ss, dist_str, ',');
        getline(ss, time_str, ',');

        try {
            int src = stoi(src_str);
            int dst = stoi(dst_str);
            double dist = stod(dist_str);
            double time = stod(time_str);

            if (!nodeExists(src) || !nodeExists(dst)) {
                cerr << "Warning: edge refers to missing node: "
                     << src << " -> " << dst << endl;
                continue;
            }

            // two-way roads
            addEdge(make_shared<Edge>(src, dst, dist, time));
            addEdge(make_shared<Edge>(dst, src, dist, time));
        }
        catch (...) {
            cerr << "Error parsing edge line: " << line << endl;
        }
    }

    edges_stream.close();
}
